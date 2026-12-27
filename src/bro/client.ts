import { EventEmitter } from "node:events";
import BroApi from "./api.ts";
import Cache from "./cache.ts";
import { toBroEmbeds, withoutEveryone } from "./convert.ts";
import Gateway from "./gateway.ts";
import SendQueue from "./sendQueue.ts";
import type { Message, OutgoingMessage, Server, Status, User } from "./types.ts";

const MESSAGES_PER_MINUTE = 60;

const mimeTypes: Record<string, string> = {
  gif: "image/gif",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  avif: "image/avif",
  txt: "text/plain",
};

interface ClientEvents {
  /** Connected and up to date. Also fires after every reconnect. */
  ready: [];
  reconnecting: [delay: number];
  auth_failed: [];
  message: [message: Message];
  message_update: [message: Message];
  server_join: [server: Server];
  server_leave: [server: Server];
  voice_join: [userId: string, channelId: string];
  voice_leave: [userId: string, channelId: string];
}

/** What the rest of the bot uses to talk to Bro app. */
export default class BroClient extends EventEmitter<ClientEvents> {
  readonly url: string;
  readonly token: string;
  readonly api: BroApi;
  readonly gateway: Gateway;
  readonly cache = new Cache();
  ready = false;
  private queue = new SendQueue(MESSAGES_PER_MINUTE, 60_000);
  private status: Status = "online";

  constructor({ url, token }: { url: string; token: string }) {
    super();
    // One listener per open page list or music session, so the usual warning would be noise.
    this.setMaxListeners(0);
    this.url = url.replace(/\/+$/, "");
    this.token = token;
    this.api = new BroApi({ url: this.url, token });
    this.gateway = new Gateway({ url: this.url, token });
    this.gateway.on("event", (t, d) => this.handle(t, d));
    this.gateway.on("reconnecting", (delay) => {
      this.ready = false;
      this.emit("reconnecting", delay);
    });
    this.gateway.on("auth_failed", () => this.emit("auth_failed"));
  }

  get user(): User {
    return this.cache.me;
  }

  /** How long the current connection has been up, in milliseconds. */
  get uptime() {
    return this.gateway.readyAt ? Date.now() - this.gateway.readyAt : 0;
  }

  connect() {
    this.gateway.connect();
  }

  disconnect() {
    this.ready = false;
    this.gateway.disconnect();
  }

  private handle(t: string, d: any) {
    if (t === "ready") {
      this.cache.reset(d);
      this.ready = true;
      // A new connection starts out online.
      if (this.status !== "online") this.gateway.send({ op: "status", status: this.status });
      this.emit("ready");
      return;
    }
    if (!this.ready) return;

    const oldVoice = t === "voice_state" ? this.cache.voice.get(d.connId) : undefined;
    const oldServer = t === "server_upsert" || t === "server_remove" ? this.cache.servers.get(d.id) : undefined;
    this.cache.apply(t, d);

    switch (t) {
      case "message_create":
        this.emit("message", d);
        break;
      case "message_update":
        this.emit("message_update", d);
        break;
      case "server_upsert":
        if (!oldServer) this.emit("server_join", d);
        break;
      case "server_remove":
        if (oldServer) this.emit("server_leave", oldServer);
        break;
      case "voice_state":
        // The same event is sent for muting and so on, which isn't joining.
        if (oldVoice?.channelId !== d.channelId) this.emit("voice_join", d.userId, d.channelId);
        break;
      case "voice_leave":
        this.emit("voice_leave", d.userId, d.channelId);
        break;
    }
  }

  /** Sends a message. Waits its turn if the bot is close to its limit of 60 a minute. */
  async send(channelId: string, message: OutgoingMessage, replyTo?: number): Promise<Message> {
    const attachments: string[] = [];
    for (const file of message.files ?? []) {
      const extension = file.name.split(".").at(-1)?.toLowerCase() ?? "";
      const type = file.type ?? mimeTypes[extension] ?? "application/octet-stream";
      attachments.push((await this.api.upload(file.name, type, file.contents)).id);
    }
    const data = {
      content: withoutEveryone(message.content ?? ""),
      embeds: toBroEmbeds(message.embeds ?? []),
      attachments,
    };
    return this.queue.add(async () => {
      try {
        return await this.api.createMessage(channelId, { ...data, replyTo });
      } catch (e) {
        // Someone deleted the message we're answering, so answer without the reply.
        const gone = replyTo && (e as { status?: number }).status === 400 && !(await this.exists(channelId, replyTo));
        if (!gone) throw e;
        return this.api.createMessage(channelId, data);
      }
    });
  }

  private async exists(channelId: string, id: number) {
    try {
      await this.api.getMessage(channelId, id);
      return true;
    } catch (e) {
      return (e as { status?: number }).status !== 404;
    }
  }

  edit(message: Message, changes: OutgoingMessage) {
    return this.api.editMessage(message.channelId, message.id, {
      content: withoutEveryone(changes.content ?? ""),
      embeds: toBroEmbeds(changes.embeds ?? []),
    });
  }

  delete(message: Message) {
    return this.api.deleteMessage(message.channelId, message.id);
  }

  react(message: Message, emoji: string) {
    return this.api.react(message.channelId, message.id, emoji);
  }

  /** Takes away the bot's own reaction. It can't remove anyone else's. */
  unreact(message: Message, emoji: string) {
    return this.api.unreact(message.channelId, message.id, emoji);
  }

  /** Sends someone a direct message, opening the chat first if needed. */
  async sendDm(userId: string, message: OutgoingMessage) {
    const me = this.user.id;
    const existing = [...this.cache.dms.values()].find(
      (c) => !c.group && c.memberIds?.length === 2 && c.memberIds.includes(userId) && c.memberIds.includes(me),
    );
    const channel = existing ?? (await this.api.openDm(userId));
    return this.send(channel.id, message);
  }

  typing(channelId: string) {
    this.gateway.send({ op: "typing", channelId });
  }

  setStatus(status: Status) {
    this.status = status;
    this.gateway.send({ op: "status", status });
  }

  /** The latest 50 messages, newest first. Only the first call per channel makes a request. */
  async recentMessages(channelId: string) {
    const known = this.cache.recentMessages(channelId);
    if (known) return known;
    this.cache.fillMessages(channelId, await this.api.getMessages(channelId));
    return this.cache.recentMessages(channelId) ?? [];
  }

  async getMessage(channelId: string, id: number) {
    return this.cache.getMessage(channelId, id) ?? (await this.api.getMessage(channelId, id));
  }

  /** The message this one replies to, unless it's gone. */
  async repliedTo(message: Message) {
    const id = typeof message.replyTo === "number" ? message.replyTo : message.replyTo?.id;
    if (!id) return;
    return this.getMessage(message.channelId, id).catch(() => undefined);
  }

  /** Files and pictures can be a path on Bro app instead of a full address. */
  fileUrl(url: string) {
    return url.startsWith("/") ? this.url + url : url;
  }
}
