import type { BroEmbed, Reaction, RichEmbed } from "./types.ts";

export const MAX_CONTENT = 4000;
export const MAX_EMBEDS = 5;

const MAX_TITLE = 200;
const MAX_DESCRIPTION = 4000;
const MAX_FIELDS = 25;
const MAX_FIELD_NAME = 200;
const MAX_FIELD_VALUE = 1000;
const MAX_FOOTER = 200;

function clip(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" });

/** Bro app has no timestamps that adapt to the reader, so times are written out. */
export function writeDate(date: Date | number | string) {
  return `${dateFormat.format(new Date(date))} UTC`;
}

function toColor(color: RichEmbed["color"]) {
  if (typeof color === "number") return `#${color.toString(16).padStart(6, "0")}`;
  return color;
}

/**
 * Turns an embed as the commands write it into one Bro app takes. Authors and thumbnails go
 * into the description, and timestamps into the footer. Returns undefined if nothing's left.
 */
export function toBroEmbed(embed: RichEmbed): BroEmbed | undefined {
  const out: BroEmbed = {};
  const description: string[] = [];

  if (embed.author?.name) {
    const { name, url } = embed.author;
    description.push(url ? `**[${name}](${url})**` : `**${name}**`);
  }
  if (embed.description?.trim()) description.push(embed.description.trim());
  if (embed.thumbnail) description.push(`[Thumbnail](${embed.thumbnail.url})`);
  if (embed.image) {
    // Only https images are shown, so anything else has to be a link.
    if (embed.image.url.startsWith("https://")) out.imageUrl = embed.image.url;
    else description.push(embed.image.url);
  }

  if (embed.title?.trim()) out.title = clip(embed.title.trim(), MAX_TITLE);
  if (embed.url) out.url = embed.url;
  if (description.length) out.description = clip(description.join("\n"), MAX_DESCRIPTION);

  const fields = (embed.fields ?? [])
    .filter((f) => f.name.trim() && f.value.trim())
    .slice(0, MAX_FIELDS)
    .map((f) => ({
      name: clip(f.name, MAX_FIELD_NAME),
      value: clip(f.value, MAX_FIELD_VALUE),
      inline: !!f.inline,
    }));
  if (fields.length) out.fields = fields;

  if (!out.title && !out.description && !out.imageUrl && !out.fields) return;

  const color = toColor(embed.color);
  if (color) out.color = color;
  const footer = [embed.footer?.text, embed.timestamp !== undefined && writeDate(embed.timestamp)].filter((v) => !!v);
  if (footer.length) out.footer = clip(footer.join(" • "), MAX_FOOTER);
  return out;
}

export function toBroEmbeds(embeds: RichEmbed[]) {
  return embeds
    .map(toBroEmbed)
    .filter((e) => e !== undefined)
    .slice(0, MAX_EMBEDS);
}

/** Stops anything the bot repeats from pinging a whole server. */
export function withoutEveryone(text: string) {
  return text.replace(/@(?=everyone\b)/gi, "@\u200b");
}

const plain = (emoji: string) => emoji.replaceAll("\ufe0f", "");

export function sameEmoji(a: string, b: string) {
  return plain(a) === plain(b);
}

/** There's no reaction event, so this works out who reacted from two copies of a message. */
export function diffReactions(before: Reaction[], after: Reaction[]) {
  const changes: { emoji: string; userId: string; added: boolean }[] = [];
  const missingFrom = (list: Reaction[], emoji: string, userId: string) =>
    !list.some((r) => r.emoji === emoji && r.userIds.includes(userId));
  for (const { emoji, userIds } of after) {
    for (const userId of userIds) if (missingFrom(before, emoji, userId)) changes.push({ emoji, userId, added: true });
  }
  for (const { emoji, userIds } of before) {
    for (const userId of userIds) if (missingFrom(after, emoji, userId)) changes.push({ emoji, userId, added: false });
  }
  return changes;
}
