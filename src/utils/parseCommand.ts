// Bro app has no interactions, so a command is just a message. This reads one: what started it,
// which command it is, and what it was given.
import type { CommandFlag } from "./types.ts";

export type OptionValue = string | number | boolean;

export interface ParsedCommand {
  /** The words after the command, without options. Something in quotes counts as one word. */
  args: string[];
  /** The same as one piece of text, with its spacing and line breaks. */
  text: string;
  options: Record<string, OptionValue>;
  /** Where each of `args` ends in `text`. */
  ends: number[];
}

/** The command was written wrong. `key` is a string in the locale files. */
export class UsageError extends Error {
  key: string;
  params: Record<string, string>;
  constructor(key: string, params: Record<string, string> = {}) {
    super(key);
    this.name = "UsageError";
    this.key = key;
    this.params = params;
  }
}

const quotes: Record<string, string> = { '"': '"', "“": "”", "„": "“" };
// Phones like to turn two hyphens into a dash.
const optionRegex = /(--|—)([a-z][\w-]*)(=?)/iy;
const linkRegex = /^<?https?:\/\//i;

const truthy = ["true", "yes", "on", "1"];
const falsy = ["false", "no", "off", "0"];

/** Reads something in quotes at `start`, if that's a whole word: a space or the end has to come after it. */
function readQuoted(text: string, start: number) {
  const closing = quotes[text[start]];
  if (!closing) return;
  for (let end = text.indexOf(closing, start + 1); end !== -1; end = text.indexOf(closing, end + 1)) {
    if (end + 1 === text.length || /\s/.test(text[end + 1])) {
      return { value: text.slice(start + 1, end), end: end + 1 };
    }
  }
}

function readWord(text: string, start: number) {
  let end = start;
  while (end < text.length && !/\s/.test(text[end])) end++;
  return { value: text.slice(start, end), end };
}

/** Takes the quotes off a text that's completely inside them. */
export function unquote(text: string) {
  const quoted = readQuoted(text, 0);
  return quoted?.end === text.length ? quoted.value : text;
}

function tokenize(text: string) {
  const args: string[] = [];
  const ends: number[] = [];
  for (let i = 0; i < text.length;) {
    if (/\s/.test(text[i])) {
      i++;
      continue;
    }
    const { value, end } = readQuoted(text, i) ?? readWord(text, i);
    args.push(value);
    ends.push(end);
    i = end;
  }
  return { args, ends };
}

function convert(flag: CommandFlag, value: string): OptionValue {
  const { name } = flag;
  switch (flag.type) {
    case "boolean": {
      const lower = value.toLowerCase();
      if (truthy.includes(lower)) return true;
      if (falsy.includes(lower)) return false;
      throw new UsageError("usage.boolean", { name });
    }
    case "integer":
    case "number": {
      const number = value.trim() ? Number(value) : Number.NaN;
      if (!Number.isFinite(number)) throw new UsageError("usage.number", { name });
      if (flag.type === "integer" && !Number.isInteger(number)) throw new UsageError("usage.integer", { name });
      const { minValue, maxValue } = flag;
      if ((minValue !== undefined && number < minValue) || (maxValue !== undefined && number > maxValue)) {
        if (maxValue === undefined) throw new UsageError("usage.min", { name, min: String(minValue) });
        if (minValue === undefined) throw new UsageError("usage.max", { name, max: String(maxValue) });
        throw new UsageError("usage.range", { name, min: String(minValue), max: String(maxValue) });
      }
      return number;
    }
    default: {
      if (flag.maxLength && value.length > flag.maxLength) {
        throw new UsageError("usage.tooLong", { name, max: String(flag.maxLength) });
      }
      if (!flag.choices) return value;
      const choice = flag.choices.find((c) => c.value.toLowerCase() === value.toLowerCase());
      if (choice) return choice.value;
      throw new UsageError("usage.choice", { name, choices: flag.choices.map((c) => c.value).join(", ") });
    }
  }
}

/** Whether something can be given without its name. */
export function isPositional(flag: CommandFlag) {
  return !!flag.classic && flag.type !== "boolean" && flag.type !== "attachment" && flag.type !== "subcommand";
}

/** Reads everything after the command's name. Throws a {@link UsageError} if it doesn't fit `flags`. */
export function parseArguments(input: string, flags: CommandFlag[]): ParsedCommand {
  const options: Record<string, OptionValue> = {};
  const named = flags.filter((f) => f.type !== "attachment" && f.type !== "subcommand");
  let text = "";
  for (let i = 0; i < input.length;) {
    const atWordStart = i === 0 || /\s/.test(input[i - 1]);
    const quoted = atWordStart && readQuoted(input, i);
    if (quoted) {
      text += input.slice(i, quoted.end);
      i = quoted.end;
      continue;
    }
    optionRegex.lastIndex = i;
    const match = atWordStart && optionRegex.exec(input);
    if (!match) {
      text += input[i++];
      continue;
    }
    const [whole, dashes, name, equals] = match;
    const flag = named.find((f) => f.name.toLowerCase() === name.toLowerCase());
    let end = i + whole.length;
    if (!flag) {
      // A dash is also just punctuation, so only two hyphens are sure to be an option.
      if (dashes === "—" || (!equals && end < input.length && !/\s/.test(input[end]))) {
        text += whole;
        i = end;
        continue;
      }
      throw new UsageError("usage.unknown", { name });
    }
    if (equals) {
      const value = readQuoted(input, end) ?? readWord(input, end);
      if (!value.value && flag.type !== "string") throw new UsageError("usage.noValue", { name: flag.name });
      options[flag.name] = convert(flag, value.value);
      end = value.end;
    } else if (end < input.length && !/\s/.test(input[end])) {
      text += whole;
      i = end;
      continue;
    } else if (flag.type === "boolean") {
      options[flag.name] = true;
    } else {
      throw new UsageError("usage.noValue", { name: flag.name });
    }
    // The space on one side goes too, so "a --b c" becomes "a c".
    if (end < input.length) end++;
    i = end;
  }
  text = text.trim();

  const { args, ends } = tokenize(text);
  const positional = flags.filter(isPositional);
  // A link next to a number is the image to use, not a wrong number.
  const words = args.filter((a) => !linkRegex.test(a));
  for (const [i, flag] of positional.entries()) {
    if (flag.type !== "integer" && flag.type !== "number") continue;
    if (flag.name in options || words[i] === undefined) continue;
    options[flag.name] = convert(flag, words[i]);
  }
  const whole = unquote(text);
  const only = positional.length === 1 ? positional[0] : undefined;
  if (only?.type === "string" && !(only.name in options) && whole) convert(only, whole);
  return { args, ends, text: whole, options };
}

/** For commands that need what was written exactly as it is, such as code. */
export function parseRaw(input: string): ParsedCommand {
  const text = input.trim();
  return { ...tokenize(text), text, options: {} };
}

export interface TriggerOptions {
  username: string;
  prefix: string;
  /** Whether it's a direct message with only the bot, where no prefix is needed. */
  dm: boolean;
  /** Whether commands starting with a slash are on. */
  slash: boolean;
  /** Whether every other kind is on. */
  classic: boolean;
}

/** Finds out if a message is meant for the bot. Returns the part after the slash, prefix or mention. */
export function matchTrigger(content: string, { username, prefix, dm, slash, classic }: TriggerOptions) {
  if (slash && content.startsWith("/")) return content.slice(1);
  if (!classic) return;
  const mention = `@${username.toLowerCase()}`;
  if (content.toLowerCase().startsWith(mention) && /^\s/.test(content.slice(mention.length))) {
    return content.slice(mention.length).trim();
  }
  if (prefix && content.startsWith(prefix)) return content.slice(prefix.length).trim();
  if (dm) return content.trim();
}

function takeWord(text: string) {
  const { value, end } = readWord(text, 0);
  return { word: value.toLowerCase(), rest: text.slice(end).trimStart() };
}

/** Looks up the command at the start of a text, going into subcommands as far as it can. */
export function findCommand<T extends { baseCommand: boolean }>(
  input: string,
  commands: ReadonlyMap<string, T>,
  aliases: ReadonlyMap<string, string>,
) {
  const first = takeWord(input);
  let name = aliases.get(first.word) ?? first.word;
  let command = commands.get(name);
  if (!command) return;
  let { rest } = first;
  while (command.baseCommand) {
    const next = takeWord(rest);
    const subName: string = aliases.get(`${name} ${next.word}`) ?? `${name} ${next.word}`;
    const sub = next.word ? commands.get(subName) : undefined;
    if (!sub) break;
    name = subName;
    command = sub;
    rest = next.rest;
  }
  return { name, command, rest, word: first.word };
}

/** What a command takes, in short, such as `<text> [--font=…]`. */
export function describeArguments(flags: CommandFlag[]) {
  const subcommands = flags.filter((f) => f.type === "subcommand").map((f) => f.name);
  if (subcommands.length) return `<${subcommands.join("|")}>`;
  const parts = flags.filter(isPositional).map((f) => (f.required ? `<${f.name}>` : `[${f.name}]`));
  if (flags.some((f) => !isPositional(f) && f.type !== "attachment")) parts.push("[options]");
  return parts.join(" ");
}

/** How many words a command needs at least. */
export function requiredArguments(flags: CommandFlag[]) {
  return flags.filter((f) => f.required && isPositional(f)).length;
}
