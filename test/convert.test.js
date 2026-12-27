import assert from "node:assert/strict";
import { test } from "node:test";
import { diffReactions, sameEmoji, toBroEmbed, toBroEmbeds, withoutEveryone, writeDate } from "../dist/bro/convert.js";

test("converts everything Bro app has a place for", () => {
  assert.deepEqual(
    toBroEmbed({
      title: "Title",
      url: "https://example.com",
      description: "Text",
      color: 0x00ff00,
      image: { url: "https://example.com/a.png" },
      fields: [{ name: "Name", value: "Value", inline: true }],
      footer: { text: "Page 1" },
    }),
    {
      title: "Title",
      url: "https://example.com",
      description: "Text",
      color: "#00ff00",
      imageUrl: "https://example.com/a.png",
      fields: [{ name: "Name", value: "Value", inline: true }],
      footer: "Page 1",
    },
  );
});

test("moves authors, thumbnails and timestamps somewhere else", () => {
  const embed = toBroEmbed({
    author: { name: "Someone", url: "https://example.com/me" },
    description: "Text",
    thumbnail: { url: "https://example.com/small.png" },
    footer: { text: "Footer" },
    timestamp: Date.UTC(2026, 0, 2, 3, 4),
  });
  assert.equal(
    embed.description,
    "**[Someone](https://example.com/me)**\nText\n[Thumbnail](https://example.com/small.png)",
  );
  assert.equal(embed.footer, `Footer • ${writeDate(Date.UTC(2026, 0, 2, 3, 4))}`);
  for (const key of ["author", "thumbnail", "timestamp"]) assert.ok(!(key in embed));
});

test("pads dark colors to six digits", () => {
  assert.equal(toBroEmbed({ title: "a", color: 0x00000f }).color, "#00000f");
});

test("links images that aren't on https", () => {
  const embed = toBroEmbed({ image: { url: "http://example.com/a.png" } });
  assert.equal(embed.imageUrl, undefined);
  assert.equal(embed.description, "http://example.com/a.png");
});

test("stays inside the limits", () => {
  const embed = toBroEmbed({
    title: "t".repeat(500),
    description: "d".repeat(5000),
    fields: Array.from({ length: 30 }, () => ({ name: "n", value: "v".repeat(2000) })),
  });
  assert.equal(embed.title.length, 200);
  assert.equal(embed.description.length, 4000);
  assert.equal(embed.fields.length, 25);
  assert.equal(embed.fields[0].value.length, 1000);
  assert.equal(toBroEmbeds(Array.from({ length: 8 }, () => ({ title: "a" }))).length, 5);
});

test("leaves out empty embeds and fields", () => {
  assert.deepEqual(toBroEmbeds([{}, { color: 1 }, { title: " " }]), []);
  assert.equal(toBroEmbed({ title: "a", fields: [{ name: "n", value: " " }] }).fields, undefined);
});

test("writes dates out", () => {
  assert.match(writeDate(Date.UTC(2026, 11, 27, 15, 30)), /^27 December 2026.*15:30 UTC$/);
});

test("can't ping everyone", () => {
  assert.ok(!withoutEveryone("hi @everyone and @Everyone").toLowerCase().includes("@everyone"));
  assert.equal(withoutEveryone("hi @someone"), "hi @someone");
});

test("finds out who reacted from two copies of a message", () => {
  const before = [{ emoji: "👍", userIds: ["a", "b"] }];
  const after = [
    { emoji: "👍", userIds: ["b"] },
    { emoji: "▶️", userIds: ["c"] },
  ];
  assert.deepEqual(diffReactions(before, after), [
    { emoji: "▶️", userId: "c", added: true },
    { emoji: "👍", userId: "a", added: false },
  ]);
  // Edits and pins send the same event.
  assert.deepEqual(diffReactions(after, after), []);
});

test("sees the two ways to write an emoji as the same", () => {
  assert.ok(sameEmoji("▶️", "▶"));
  assert.ok(!sameEmoji("▶️", "◀️"));
});
