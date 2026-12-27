import type { Channel, CustomEmoji, Message, Ready, Server, User, VoiceState } from "./types.ts";

const MESSAGES_PER_CHANNEL = 50;

/** Everything the gateway has told us. Filled from `ready`, then kept up to date by later events. */
export default class Cache {
  me!: User;
  users = new Map<string, User>();
  servers = new Map<string, Server>();
  dms = new Map<string, Channel>();
  emojis = new Map<string, CustomEmoji>();
  /** By connection, because someone can be connected from more than one device. */
  voice = new Map<string, VoiceState>();
  fileTicket = "";
  private messages = new Map<string, Map<number, Message>>();
  /** Channels whose recent messages are all here, rather than only those since we connected. */
  private complete = new Set<string>();

  /** Starts from nothing every time, since anything could have changed while disconnected. */
  reset(ready: Ready) {
    this.me = ready.me;
    this.users = new Map(ready.users.map((u) => [u.id, u]));
    this.users.set(ready.me.id, ready.me);
    this.servers = new Map(ready.servers.map((s) => [s.id, s]));
    this.dms = new Map(ready.dms.map((c) => [c.id, c]));
    this.emojis = new Map(ready.emojis.map((e) => [e.id, e]));
    this.voice = new Map(ready.voice.map((v) => [v.connId, v]));
    this.fileTicket = ready.fileTicket;
    this.messages.clear();
    this.complete.clear();
  }

  apply(t: string, d: any) {
    switch (t) {
      case "message_create":
        this.addMessage(d);
        break;
      case "message_update":
        if (this.messages.get(d.channelId)?.has(d.id)) this.messages.get(d.channelId)!.set(d.id, d);
        break;
      case "message_delete":
        this.messages.get(d.channelId)?.delete(d.id);
        break;
      case "user_update":
        this.users.set(d.id, d);
        if (d.id === this.me?.id) this.me = d;
        break;
      case "server_upsert": {
        for (const old of this.servers.get(d.id)?.emojis ?? []) this.emojis.delete(old.id);
        for (const emoji of (d as Server).emojis ?? []) this.emojis.set(emoji.id, emoji);
        this.servers.set(d.id, d);
        break;
      }
      case "server_remove":
        for (const channel of this.servers.get(d.id)?.channels ?? []) this.dropChannel(channel.id);
        this.servers.delete(d.id);
        break;
      case "dm_upsert":
        this.dms.set(d.id, d);
        break;
      case "dm_remove":
        this.dms.delete(d.id);
        this.dropChannel(d.id);
        break;
      case "voice_state":
        this.voice.set(d.connId, d);
        break;
      case "voice_leave":
        this.voice.delete(d.connId);
        break;
    }
  }

  channel(id: string): Channel | undefined {
    const dm = this.dms.get(id);
    if (dm) return dm;
    for (const server of this.servers.values()) {
      const channel = server.channels.find((c) => c.id === id);
      if (channel) return channel;
    }
  }

  serverOf(channelId: string): Server | undefined {
    for (const server of this.servers.values()) {
      if (server.channels.some((c) => c.id === channelId)) return server;
    }
  }

  userByName(username: string): User | undefined {
    const wanted = username.toLowerCase();
    for (const user of this.users.values()) if (user.username === wanted) return user;
  }

  /** People in a call, once each, without this bot. */
  inCall(channelId: string): User[] {
    const ids = new Set<string>();
    for (const state of this.voice.values()) {
      if (state.channelId === channelId && state.userId !== this.me.id) ids.add(state.userId);
    }
    return [...ids].map((id) => this.users.get(id)).filter((u) => u !== undefined);
  }

  /** The voice channel someone is in, if it belongs to this server. */
  voiceChannelOf(userId: string, server: Server): Channel | undefined {
    for (const state of this.voice.values()) {
      if (state.userId !== userId) continue;
      const channel = server.channels.find((c) => c.id === state.channelId);
      if (channel) return channel;
    }
  }

  getMessage(channelId: string, id: number) {
    return this.messages.get(channelId)?.get(id);
  }

  /** The last 50 messages, newest first, or undefined if they have to be fetched. */
  recentMessages(channelId: string): Message[] | undefined {
    if (!this.complete.has(channelId)) return;
    return [...(this.messages.get(channelId)?.values() ?? [])].sort((a, b) => b.id - a.id);
  }

  fillMessages(channelId: string, messages: Message[]) {
    for (const message of messages) this.addMessage(message);
    this.complete.add(channelId);
  }

  private addMessage(message: Message) {
    let list = this.messages.get(message.channelId);
    if (!list) this.messages.set(message.channelId, (list = new Map()));
    list.set(message.id, message);
    if (list.size > MESSAGES_PER_CHANNEL) list.delete(Math.min(...list.keys()));
  }

  private dropChannel(id: string) {
    this.messages.delete(id);
    this.complete.delete(id);
    for (const [connId, state] of this.voice) if (state.channelId === id) this.voice.delete(connId);
  }
}
