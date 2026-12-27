import { EventEmitter } from "node:events";
import type BroClient from "../bro/client.ts";
import { diffReactions } from "../bro/convert.ts";
import type { Message, Reaction } from "../bro/types.ts";

const DEFAULT_TIME_MS = 120_000;

interface ReactionCollectorEvents {
  /** Someone added a reaction or took it away again. */
  press: [emoji: string, userId: string];
  /** Time ran out, or it was stopped. */
  end: [];
}

/**
 * Turns the reactions on a message into something like buttons. Bro app sends the whole message
 * when any of it changes, so this compares its reactions with the last ones it knew.
 *
 * A bot can't take away other people's reactions, so taking one back counts as a press as well.
 */
export default class ReactionCollector extends EventEmitter<ReactionCollectorEvents> {
  private client: BroClient;
  private message: Message;
  private reactions: Reaction[];
  private time: number;
  private timer: ReturnType<typeof setTimeout>;
  private ended = false;

  constructor(client: BroClient, message: Message, time = DEFAULT_TIME_MS) {
    super();
    this.client = client;
    this.message = message;
    this.reactions = message.reactions;
    this.time = time;
    this.timer = setTimeout(() => this.stop(), time);
    client.on("message_update", this.update);
  }

  /** Starts the countdown over. */
  extend() {
    if (this.ended) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.stop(), this.time);
  }

  stop() {
    if (this.ended) return;
    this.ended = true;
    clearTimeout(this.timer);
    this.client.off("message_update", this.update);
    this.emit("end");
  }

  private update = (message: Message) => {
    if (message.id !== this.message.id || message.channelId !== this.message.channelId) return;
    const changes = diffReactions(this.reactions, message.reactions);
    this.reactions = message.reactions;
    for (const { emoji, userId } of changes) {
      if (!this.ended && userId !== this.client.user.id) this.emit("press", emoji, userId);
    }
  };
}
