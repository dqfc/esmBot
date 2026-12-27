import { setTimeout as sleep } from "node:timers/promises";
import axios, { type AxiosInstance, type AxiosRequestConfig, isAxiosError } from "axios";
import type { Attachment, BotCommand, BroEmbed, Channel, Message, User } from "./types.ts";

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

const RATE_LIMIT_WAIT_MS = 60_000;
const MAX_RATE_LIMIT_RETRIES = 2;
// The usual 30 seconds isn't enough for a 50 MB file on a slow connection.
const UPLOAD_TIMEOUT_MS = 5 * 60_000;

/** A failed request. `status` is missing when no reply came back at all. */
export class BroError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "BroError";
    this.status = status;
  }
}

/**
 * Turns any request failure into a readable error. The original isn't kept as the cause,
 * because it holds the request headers, and so the token.
 */
export function toBroError(error: unknown): BroError {
  if (error instanceof BroError) return error;
  if (!isAxiosError(error)) return new BroError(error instanceof Error ? error.message : String(error));
  const status = error.response?.status;
  const data = error.response?.data as { error?: unknown } | undefined;
  if (typeof data?.error === "string") return new BroError(data.error, status);
  if (status) return new BroError(`Bro app replied with status ${status}`, status);
  if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT")
    return new BroError("Bro app took too long to reply");
  return new BroError(`Couldn't reach Bro app (${error.code ?? error.message})`);
}

interface ApiOptions {
  url: string;
  token: string;
  /** Only changed by tests. */
  rateLimitWait?: number;
  adapter?: AxiosRequestConfig["adapter"];
}

export default class BroApi {
  readonly http: AxiosInstance;
  private rateLimitWait: number;

  constructor({ url, token, rateLimitWait = RATE_LIMIT_WAIT_MS, adapter }: ApiOptions) {
    this.rateLimitWait = rateLimitWait;
    this.http = axios.create({
      baseURL: `${url.replace(/\/+$/, "")}/api/`,
      headers: { Authorization: `Bot ${token}` },
      timeout: 30_000,
      maxBodyLength: MAX_UPLOAD_BYTES,
      ...(adapter ? { adapter } : {}),
    });
  }

  /**
   * Only a 429 is ever retried: it means the request was turned away, so trying again can't
   * send something twice. After a timeout there's no way to know.
   */
  async request<T>(config: AxiosRequestConfig): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return (await this.http.request<T>(config)).data;
      } catch (e) {
        const error = toBroError(e);
        if (error.status !== 429 || attempt >= MAX_RATE_LIMIT_RETRIES) throw error;
        await sleep(this.rateLimitWait);
      }
    }
  }

  setCommands(commands: BotCommand[]) {
    return this.request<unknown>({ method: "PUT", url: "commands", data: { commands } });
  }

  updateMe(changes: { displayName?: string; statusText?: string; bio?: string }) {
    return this.request<User>({ method: "PATCH", url: "me", data: changes });
  }

  /** The latest 50, oldest first. */
  async getMessages(channelId: string) {
    const page = await this.request<{ messages: Message[] }>({
      url: `channels/${encodeURIComponent(channelId)}/messages`,
    });
    return page.messages;
  }

  /**
   * Looks the message up by its place in the history. There's a request for just one message,
   * but Bro app answers that one with the latest 50 instead.
   */
  async getMessage(channelId: string, id: number) {
    const page = await this.request<{ messages: Message[] }>({
      url: `channels/${encodeURIComponent(channelId)}/messages`,
      params: { around: id },
    });
    const message = page.messages.find((m) => m.id === id);
    if (!message) throw new BroError("That message is gone", 404);
    return message;
  }

  createMessage(
    channelId: string,
    data: { content?: string; embeds?: BroEmbed[]; replyTo?: number; attachments?: string[] },
  ) {
    return this.request<Message>({ method: "POST", url: `channels/${encodeURIComponent(channelId)}/messages`, data });
  }

  editMessage(channelId: string, id: number, data: { content?: string; embeds?: BroEmbed[] }) {
    return this.request<Message>({
      method: "PATCH",
      url: `channels/${encodeURIComponent(channelId)}/messages/${id}`,
      data,
    });
  }

  deleteMessage(channelId: string, id: number) {
    return this.request<unknown>({ method: "DELETE", url: `channels/${encodeURIComponent(channelId)}/messages/${id}` });
  }

  react(channelId: string, id: number, emoji: string) {
    return this.request<unknown>({ method: "PUT", url: this.reactionPath(channelId, id, emoji) });
  }

  unreact(channelId: string, id: number, emoji: string) {
    return this.request<unknown>({ method: "DELETE", url: this.reactionPath(channelId, id, emoji) });
  }

  private reactionPath(channelId: string, id: number, emoji: string) {
    return `channels/${encodeURIComponent(channelId)}/messages/${id}/reactions/${encodeURIComponent(emoji)}`;
  }

  openDm(userId: string) {
    return this.request<Channel>({ method: "POST", url: "dms", data: { userIds: [userId] } });
  }

  upload(name: string, type: string, contents: Buffer) {
    return this.request<Attachment>({
      method: "POST",
      url: "upload",
      params: { name, type },
      data: contents,
      headers: { "Content-Type": type },
      timeout: UPLOAD_TIMEOUT_MS,
    });
  }

  async getIceServers() {
    const { iceServers } = await this.request<{ iceServers: { urls: string | string[] }[] }>({ url: "ice" });
    return iceServers;
  }
}
