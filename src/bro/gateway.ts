import { EventEmitter } from "node:events";
import WebSocket from "ws";

export interface GatewayOptions {
  /** The address you open Bro app at. */
  url: string;
  token: string;
  pingInterval?: number;
  pongTimeout?: number;
  readyTimeout?: number;
  /** The first wait before reconnecting. It doubles each time, up to `maxDelay`. */
  minDelay?: number;
  maxDelay?: number;
}

interface GatewayEvents {
  event: [t: string, d: any];
  ready: [d: any];
  /** The connection closed, and another try comes in `delay` milliseconds. */
  reconnecting: [delay: number];
  /** The token doesn't work. The gateway has stopped. */
  auth_failed: [];
}

/** How long to wait before try number `attempt`, counting from 0. */
export function backoff(attempt: number, min: number, max: number) {
  return Math.min(max, min * 2 ** attempt);
}

/** One connection to Bro app that puts itself back together when it drops. */
export default class Gateway extends EventEmitter<GatewayEvents> {
  /** Round trip of the last ping, in milliseconds. */
  latency: number | undefined;
  /** When the current connection became ready. */
  readyAt: number | undefined;

  private options: Required<GatewayOptions>;
  private ws: WebSocket | undefined;
  private attempt = 0;
  private stopped = true;
  private pingTimer: ReturnType<typeof setInterval> | undefined;
  private pongTimer: ReturnType<typeof setTimeout> | undefined;
  private readyTimer: ReturnType<typeof setTimeout> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(options: GatewayOptions) {
    super();
    this.options = {
      pingInterval: 30_000,
      pongTimeout: 10_000,
      readyTimeout: 30_000,
      minDelay: 3_000,
      maxDelay: 60_000,
      ...options,
    };
  }

  connect() {
    if (!this.stopped) return;
    this.stopped = false;
    this.attempt = 0;
    this.open();
  }

  disconnect() {
    this.stopped = true;
    clearTimeout(this.retryTimer);
    this.clearTimers();
    this.readyAt = undefined;
    this.ws?.close();
    this.ws = undefined;
  }

  /** Returns whether it could be sent. */
  send(message: object) {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(message));
    return true;
  }

  private open() {
    const { url, token, pingInterval, pongTimeout, readyTimeout } = this.options;
    const ws = new WebSocket(`${url.replace(/\/+$/, "").replace(/^http/, "ws")}/api/ws`, {
      handshakeTimeout: readyTimeout,
    });
    this.ws = ws;

    ws.on("open", () => {
      ws.send(JSON.stringify({ op: "identify", token }));
      this.readyTimer = setTimeout(() => ws.terminate(), readyTimeout);
      this.pingTimer = setInterval(() => {
        if (ws.readyState !== WebSocket.OPEN) return;
        const sent = performance.now();
        ws.send("ping");
        this.onPong = () => {
          this.latency = performance.now() - sent;
        };
        clearTimeout(this.pongTimer);
        this.pongTimer = setTimeout(() => ws.terminate(), pongTimeout);
      }, pingInterval);
    });

    ws.on("message", (raw) => {
      if (ws !== this.ws) return;
      const text = raw.toString();
      if (text === "pong") {
        clearTimeout(this.pongTimer);
        this.onPong?.();
        return;
      }
      let message: { t?: unknown; d?: unknown };
      try {
        message = JSON.parse(text);
      } catch {
        return;
      }
      if (typeof message?.t !== "string") return;
      if (message.t === "auth_failed") {
        this.disconnect();
        this.emit("auth_failed");
        return;
      }
      if (message.t === "ready") {
        clearTimeout(this.readyTimer);
        this.attempt = 0;
        this.readyAt = Date.now();
        this.emit("ready", message.d);
      }
      this.emit("event", message.t, message.d);
    });

    // Always followed by a close, which is where the reconnect happens.
    ws.on("error", () => {});
    ws.on("close", () => {
      if (ws !== this.ws || this.stopped) return;
      this.clearTimers();
      this.readyAt = undefined;
      const delay = backoff(this.attempt++, this.options.minDelay, this.options.maxDelay);
      this.retryTimer = setTimeout(() => this.open(), delay);
      this.emit("reconnecting", delay);
    });
  }

  private onPong: (() => void) | undefined;

  private clearTimers() {
    clearInterval(this.pingTimer);
    clearTimeout(this.pongTimer);
    clearTimeout(this.readyTimer);
    this.onPong = undefined;
  }
}
