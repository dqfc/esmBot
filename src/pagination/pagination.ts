import type Command from "#cmd-classes/command.js";
import { sameEmoji } from "../bro/convert.ts";
import type { Message, OutgoingMessage } from "../bro/types.ts";
import logger from "../utils/logger.ts";
import ReactionCollector from "./reactionCollector.ts";

export { ReactionCollector };

type Pages = OutgoingMessage[];

interface ClassType<InstanceType extends {} = {}> extends Function {
  new (...args: any[]): InstanceType;
  prototype: InstanceType;
}

const BACK = "◀️";
const FORWARD = "▶️";
const DELETE = "🗑️";

/** Jumps to a page, counting from 1. Returns false if there's no such page. */
type Jump = (page: number) => Promise<boolean>;

/** Everyone's latest list in each channel, for the page command. */
const openLists = new Map<string, Jump>();

export function getOpenList(channelId: string, userId: string) {
  return openLists.get(`${channelId}:${userId}`);
}

export function PaginationMixin<TBase extends ClassType<Command>>(Base: TBase) {
  return class Pagination extends Base {
    pages: Pages = [];
    page: number = 0;

    async paginator(pages: Pages) {
      this.page = 0;
      this.pages = pages;
      return this.render();
    }

    /** The current page, with a line on how to get to the others. */
    render(hint = true): OutgoingMessage {
      const page = this.pages[this.page];
      if (!page || this.pages.length < 2 || !hint) return page;
      const text = this.getString("pagination.hint", { params: { back: "◀", forward: "▶", delete: "🗑" } });
      const last = page.embeds?.at(-1);
      if (!last) return { ...page, content: `${page.content ?? ""}\n*${text}*` };
      const footer = { text: [last.footer?.text, text].filter((v) => !!v).join(" • ") };
      return { ...page, embeds: [...page.embeds!.slice(0, -1), { ...last, footer }] };
    }

    async finalize(message?: Message) {
      if (!message || this.pages.length < 2) return;
      const key = `${this.message.channelId}:${this.author.id}`;
      const collector = new ReactionCollector(this.client, message);

      const show = async (page: number) => {
        this.page = page;
        collector.extend();
        try {
          await this.client.edit(message, this.render());
        } catch (e) {
          logger.warn(`Failed to change the page: ${e}`);
        }
      };
      const jump: Jump = async (number) => {
        if (!Number.isInteger(number) || number < 1 || number > this.pages.length) return false;
        await show(number - 1);
        return true;
      };
      openLists.set(key, jump);

      let deleted = false;
      collector.on("press", (emoji, userId) => {
        if (userId !== this.author.id) return;
        const { length } = this.pages;
        if (sameEmoji(emoji, BACK)) void show((this.page + length - 1) % length);
        else if (sameEmoji(emoji, FORWARD)) void show((this.page + 1) % length);
        else if (sameEmoji(emoji, DELETE)) {
          deleted = true;
          collector.stop();
          this.client.delete(message).catch((e) => logger.warn(`Failed to delete pagination message: ${e}`));
        }
      });
      collector.once("end", async () => {
        if (openLists.get(key) === jump) openLists.delete(key);
        if (deleted) return;
        try {
          for (const emoji of [BACK, FORWARD, DELETE]) await this.client.unreact(message, emoji);
          await this.client.edit(message, this.render(false));
        } catch (e) {
          logger.warn(`Failed to clean up a list of pages: ${e}`);
        }
      });

      try {
        for (const emoji of [BACK, FORWARD, DELETE]) await this.client.react(message, emoji);
      } catch (e) {
        logger.warn(`Failed to add reactions for changing the page: ${e}`);
      }
    }
  };
}
