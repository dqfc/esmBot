import { Buffer } from "node:buffer";
import { getString } from "#utils/i18n.js";
import { findUser, isOwner } from "#utils/mentions.js";
import {
  describeArguments,
  type OptionValue,
  type ParsedCommand,
  requiredArguments,
  unquote,
} from "#utils/parseCommand.js";
import { getEnv } from "#utils/runtime.js";
import { cleanMessage } from "#utils/sanitize.js";
import type { CommandFlag } from "#utils/types.js";
import type BroClient from "../bro/client.ts";
import { MAX_CONTENT } from "../bro/convert.ts";
import type { Attachment, Channel, Member, Message, OutgoingMessage, Server, User } from "../bro/types.ts";
import type { DatabasePlugin } from "../database.ts";

export type CommandOptions = {
  cmdName: string;
  message: Message;
  channel: Channel;
  author: User;
  parsed: ParsedCommand;
  /** What to write in front of a command when showing how to use it. */
  prefix: string;
};

const MAILBOX = "📬";

class Command {
  client: BroClient;
  origOptions: CommandOptions;
  success: boolean;
  locale: string;
  cmdName: string;
  prefix: string;

  database?: DatabasePlugin;
  message: Message;
  channel: Channel;
  /** Missing in direct messages and group chats. */
  server: Server | null;
  /** The author's place in the server. */
  member: Member | null;
  author: User;

  /** The words after the command. Something in quotes is one word. */
  args: string[];
  /** Everything after the command as one text, without options. */
  text: string;
  options: Record<string, OptionValue>;

  constructor(client: BroClient, database: DatabasePlugin | undefined, options: CommandOptions) {
    this.client = client;
    this.database = database;
    this.origOptions = options;
    this.success = true;
    this.locale = getEnv("LOCALE") || "en-US";
    this.cmdName = options.cmdName;
    this.prefix = options.prefix;
    this.message = options.message;
    this.channel = options.channel;
    this.author = options.author;
    this.server = client.cache.serverOf(options.channel.id) ?? null;
    this.member = this.server?.members.find((m) => m.userId === this.author.id) ?? null;
    this.args = options.parsed.args;
    this.text = options.parsed.text;
    this.options = options.parsed.options;
  }

  /** Whether the author runs the server they're in. Bro app only has owners, admins and members. */
  get isAdmin() {
    return this.member?.role === "owner" || this.member?.role === "admin";
  }

  /** Whether the author runs this bot. */
  get isOwner() {
    return isOwner(this.author);
  }

  /** Whether something the command needs wasn't given. */
  get missingArguments() {
    return this.args.length < requiredArguments((this.constructor as typeof Command).flags);
  }

  /** A line that shows how to write this command. */
  get usage() {
    const { flags } = this.constructor as typeof Command;
    const base = this.cmdName.split(" ")[0];
    return this.getString("usage.usage", {
      params: {
        usage: `${this.prefix}${this.cmdName} ${describeArguments(flags)}`.trim(),
        help: `${this.prefix}help ${base === this.cmdName ? base : this.cmdName}`,
      },
    });
  }

  /**
   * The main command function.
   */
  async run(): Promise<string | OutgoingMessage | undefined> {
    this.success = false;
    return this.getString(`commands.responses.${this.cmdName}.invalid`);
  }

  /**
   * The function to run after sending the output.
   */
  async finalize(_res?: Message) {}

  /**
   * Replies to the message that invoked the command. Something ephemeral goes to a direct message
   * instead, since Bro app can't show a message to just one person in a channel.
   */
  async reply(message: OutgoingMessage, options: { ephemeral?: boolean } = {}): Promise<Message> {
    if (message.content && message.content.length > MAX_CONTENT) {
      const file = { name: "result.txt", contents: Buffer.from(message.content) };
      message = { ...message, content: this.getString("tooLarge"), files: [...(message.files ?? []), file] };
    }
    if (options.ephemeral && (this.channel.type !== "dm" || this.channel.group)) {
      try {
        const sent = await this.client.sendDm(this.author.id, message);
        await this.client.react(this.message, MAILBOX).catch(() => {});
        return sent;
      } catch {
        // They can't be reached there, so here will have to do.
      }
    }
    return this.client.send(this.message.channelId, message, this.message.id);
  }

  /** Shows that the bot is busy. */
  async acknowledge() {
    this.client.typing(this.message.channelId);
  }

  getString(key: string, params?: { returnNull?: false; params?: { [key: string]: string } }): string;
  getString(key: string, params: { returnNull: boolean; params?: { [key: string]: string } }): string | undefined;
  getString(key: string, params?: { returnNull?: boolean; params?: { [key: string]: string } }): string | undefined {
    return getString(key, {
      locale: this.locale,
      returnNull: params?.returnNull ?? false,
      ...params,
    });
  }

  /** Everything after the first `count` words, with its spacing and line breaks. */
  textAfter(count: number) {
    const { ends, text } = this.origOptions.parsed;
    return unquote(text.slice(ends[count - 1] ?? text.length).trim());
  }

  // For all of these, `defaultArg` means it can also be written without its name.

  getOption(key: string, type: CommandFlag["type"], defaultArg?: boolean) {
    switch (type) {
      case "boolean":
        return this.getOptionBoolean(key);
      case "number":
      case "integer":
        return this.getOptionNumber(key);
      case "user":
        return this.getOptionUser(key, defaultArg);
      case "attachment":
        return this.getOptionAttachment();
      default:
        return this.getOptionString(key, defaultArg);
    }
  }

  getOptionString(key: string, defaultArg?: boolean): string | undefined {
    const option = this.options[key];
    if (option !== undefined) return String(option);
    return (defaultArg && this.text) || undefined;
  }

  getOptionBoolean(key: string): boolean | undefined {
    const option = this.options[key];
    return option === undefined ? undefined : !!option;
  }

  getOptionNumber(key: string): number | undefined {
    const option = this.options[key];
    return typeof option === "number" ? option : undefined;
  }

  getOptionInteger(key: string): number | undefined {
    return this.getOptionNumber(key);
  }

  getOptionUser(key: string, defaultArg?: boolean): User | undefined {
    const query = this.getOptionString(key, defaultArg);
    return query ? findUser(this.client, query, this.server) : undefined;
  }

  getOptionAttachment(): Attachment | undefined {
    return this.message.attachments[0];
  }

  /** Prepares text for an image. */
  clean(text: string) {
    return cleanMessage(this.client, this.message, text);
  }

  static init() {
    return this;
  }

  static description = "No description found";
  static aliases: string[] = [];
  static flags: CommandFlag[] = [];
  /** Answers in a direct message instead of the channel. */
  static ephemeral = false;
  static dbRequired = false;
  static directAllowed = true;
  static adminOnly = false;
  /** Gets everything after the command exactly as it was written, options and quotes included. */
  static rawArgs = false;
}

export default Command;
