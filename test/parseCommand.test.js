import assert from "node:assert/strict";
import { test } from "node:test";
import {
  describeArguments,
  findCommand,
  matchTrigger,
  parseArguments,
  parseRaw,
  requiredArguments,
  UsageError,
} from "../dist/utils/parseCommand.js";

const flags = [
  { name: "text", type: "string", description: "", classic: true, required: true },
  {
    name: "font",
    type: "string",
    description: "",
    choices: ["impact", "comic sans ms"].map((v) => ({ name: v, value: v })),
  },
  { name: "togif", type: "boolean", description: "" },
  { name: "size", type: "integer", description: "", minValue: 1, maxValue: 10 },
];
const usageError = (key) => (e) => e instanceof UsageError && e.key === key;

test("splits words, keeping quoted ones together", () => {
  const { args, text } = parseArguments('one "two three" “four five”', flags);
  assert.deepEqual(args, ["one", "two three", "four five"]);
  assert.equal(text, 'one "two three" “four five”');
});

test("takes the quotes off when everything is in them", () => {
  assert.equal(parseArguments('"hello   there"', flags).text, "hello   there");
});

test("leaves apostrophes and quotes in the middle of a word alone", () => {
  assert.equal(parseArguments(`don't say 5"6 "`, flags).text, `don't say 5"6 "`);
});

test("keeps line breaks and spacing", () => {
  assert.equal(parseArguments("top\n\nbottom  text", flags).text, "top\n\nbottom  text");
});

test("reads options anywhere and takes them out of the text", () => {
  const { text, options } = parseArguments('--togif hello --font="Comic Sans MS" world --size=3', flags);
  assert.equal(text, "hello world");
  assert.deepEqual(options, { togif: true, font: "comic sans ms", size: 3 });
});

test("reads an option that a phone wrote with a dash", () => {
  assert.deepEqual(parseArguments("hello —togif", flags).options, { togif: true });
});

test("doesn't look for options inside quotes", () => {
  const { text, options } = parseArguments('"what does --font do"', flags);
  assert.equal(text, "what does --font do");
  assert.deepEqual(options, {});
});

test("turns booleans off", () => {
  assert.deepEqual(parseArguments("--togif=no", flags).options, { togif: false });
});

test("complains about options that are wrong", () => {
  assert.throws(() => parseArguments("--nope", flags), usageError("usage.unknown"));
  assert.throws(() => parseArguments("--font", flags), usageError("usage.noValue"));
  assert.throws(() => parseArguments("--font=papyrus", flags), usageError("usage.choice"));
  assert.throws(() => parseArguments("--size=big", flags), usageError("usage.number"));
  assert.throws(() => parseArguments("--size=1.5", flags), usageError("usage.integer"));
  assert.throws(() => parseArguments("--size=11", flags), usageError("usage.range"));
  assert.throws(() => parseArguments("--togif=maybe", flags), usageError("usage.boolean"));
});

test("reads numbers without a name, skipping links", () => {
  const number = [{ name: "angle", type: "number", description: "", classic: true }];
  assert.equal(parseArguments("90", number).options.angle, 90);
  assert.equal(parseArguments("https://example.com/a.png 45", number).options.angle, 45);
  assert.deepEqual(parseArguments("", number).options, {});
  assert.throws(() => parseArguments("sideways", number), usageError("usage.number"));
});

test("leaves raw text exactly as it was", () => {
  const { text, options } = parseRaw('let a = "b";\n  a-- --togif ');
  assert.equal(text, 'let a = "b";\n  a-- --togif');
  assert.deepEqual(options, {});
});

const trigger = { username: "esmbot", prefix: "&", dm: false, slash: true, classic: true };

test("recognizes slashes, prefixes and mentions", () => {
  assert.equal(matchTrigger("/caption hi", trigger), "caption hi");
  assert.equal(matchTrigger("&caption hi", trigger), "caption hi");
  assert.equal(matchTrigger("@esmBot caption hi", trigger), "caption hi");
});

test("ignores everything else", () => {
  assert.equal(matchTrigger("caption hi", trigger), undefined);
  assert.equal(matchTrigger("@esmbot2 caption hi", trigger), undefined);
  assert.equal(matchTrigger("/caption hi", { ...trigger, slash: false, prefix: "&" }), undefined);
  assert.equal(matchTrigger("&caption hi", { ...trigger, classic: false }), undefined);
});

test("needs no prefix in a direct message", () => {
  assert.equal(matchTrigger("caption hi", { ...trigger, dm: true }), "caption hi");
});

const commands = new Map(
  Object.entries({
    caption: { baseCommand: false },
    tags: { baseCommand: true },
    "tags add": { baseCommand: false },
    "tags role": { baseCommand: true },
    "tags role add": { baseCommand: false },
    "music queue": { baseCommand: false },
  }),
);
const aliases = new Map([
  ["memecaption", "caption"],
  ["queue", "music queue"],
  ["t", "tags"],
]);

test("finds commands, aliases and subcommands", () => {
  const find = (input) => {
    const found = findCommand(input, commands, aliases);
    return found && [found.name, found.rest];
  };
  assert.deepEqual(find("Caption Hello There"), ["caption", "Hello There"]);
  assert.deepEqual(find("memecaption hi"), ["caption", "hi"]);
  assert.deepEqual(find("tags add name some\ntext"), ["tags add", "name some\ntext"]);
  assert.deepEqual(find("t role add everyone"), ["tags role add", "everyone"]);
  assert.deepEqual(find("tags something"), ["tags", "something"]);
  assert.deepEqual(find("queue"), ["music queue", ""]);
  assert.equal(find("nothing"), undefined);
  assert.equal(find(""), undefined);
});

test("describes what a command takes", () => {
  assert.equal(describeArguments(flags), "<text> [options]");
  assert.equal(requiredArguments(flags), 1);
  assert.equal(
    describeArguments([
      { name: "add", type: "subcommand", description: "" },
      { name: "remove", type: "subcommand", description: "" },
    ]),
    "<add|remove>",
  );
});
