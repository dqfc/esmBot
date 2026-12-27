import type BroClient from "../bro/client.ts";
import type { Message } from "../bro/types.ts";
import { request } from "./media.ts";
import { getEnv } from "./runtime.ts";
import type { MediaMeta } from "./types.ts";

const tenorURLs = ["tenor.com", "www.tenor.com"];
const giphyURLs = ["giphy.com", "www.giphy.com", "i.giphy.com"];
const giphyMediaURLs = [
  // there could be more of these
  "media.giphy.com",
  "media0.giphy.com",
  "media1.giphy.com",
  "media2.giphy.com",
  "media3.giphy.com",
  "media4.giphy.com",
];
const klipyURLs = ["klipy.com"];
const gifdexURLs = ["gifdex.net"];

const combined = [...tenorURLs, ...giphyURLs, ...giphyMediaURLs, ...klipyURLs, ...gifdexURLs];

const imageExtension = /\.(?:png|jpe?g|gif|webp|avif|heif)$/i;
const linkRegex = /https?:\/\/[^\s<>|]+/gi;
/** Links in one message that get opened to see if they're an image. */
const MAX_LINKS = 3;

type KlipyMediaObject = {
  url: string;
  width: number;
  height: number;
  size: number;
};

type KlipyMediaTypes = {
  gif: KlipyMediaObject;
  webp: KlipyMediaObject;
  jpg: KlipyMediaObject;
  mp4: KlipyMediaObject;
  webm: KlipyMediaObject;
};

type KlipyMediaResult = {
  id: number;
  slug: string;
  title: string;
  file: {
    hd: KlipyMediaTypes;
    md: KlipyMediaTypes;
    sm: KlipyMediaTypes;
    xs: KlipyMediaTypes;
  };
  tags: string[];
  type: string;
  blur_preview: string;
};

type KlipyResponse = {
  result: boolean;
  errors?: {
    message: string[];
  };
  data: {
    data: KlipyMediaResult[];
  };
};

const tenorRegex = /^https:\/\/media\d?\.tenor\.com(?:\/m)?\/([\w-%]+)\/[\w-%]+\.gif$/;

/**
 * Gets proper media paths. Links to a GIF site's page turn into the GIF itself.
 */
async function getMedia(link: string): Promise<string | undefined> {
  if (!URL.canParse(link)) return;
  const url = new URL(link);
  if (url.protocol !== "http:" && url.protocol !== "https:") return;
  const { host } = url;
  if (!combined.includes(host)) return url.toString();

  const parts = url.pathname.split("/");
  if (tenorURLs.includes(host) && url.pathname.startsWith("/view/")) {
    if (!url.pathname.endsWith(".gif")) url.pathname += ".gif";

    const redirectReq = await fetch(url, { method: "HEAD", redirect: "manual" });
    if (redirectReq.status !== 301 && redirectReq.status !== 302) return;

    const redirect = redirectReq.headers.get("location");
    if (!redirect) return;

    // format it into a "proper" raw link
    const match = tenorRegex.exec(redirect);
    return match ? `https://c.tenor.com/${match[1]}/tenor.gif` : undefined;
  }
  if (klipyURLs.includes(host)) {
    const klipyKey = getEnv("KLIPY");
    if (!klipyKey || !url.pathname.startsWith("/gifs/")) return;

    const id = url.pathname.replace("/gifs/", "");
    const data = await fetch(`https://api.klipy.com/api/v1/${klipyKey}/gifs/items?slugs=${id}`);
    if (data.status === 429) return;

    const json = (await data.json()) as KlipyResponse;
    if (json.errors) throw AggregateError(json.errors.message);
    return json.data.data[0]?.file.hd.gif.url;
  }
  if (giphyURLs.includes(host)) {
    // Can result in an HTML page instead of a WEBP
    const id = parts[2]?.split("-").pop();
    return id ? `https://media0.giphy.com/media/${id}/giphy.webp` : undefined;
  }
  if (giphyMediaURLs.includes(host)) {
    return parts[2] ? `https://media0.giphy.com/media/${parts[2]}/giphy.webp` : undefined;
  }
  if (gifdexURLs.includes(host)) {
    // technically any atproto blob CDN/proxy could work here
    // (or even fetching the original data from the uploader's PDS!),
    // we're just using gifdex's proxy for now for simplicity's sake
    // could look into swapping it out in the future
    const id = parts[4]?.split(":")[1];
    return id ? `https://media.gifdex.net/media/gif/${parts[2]}/${id}.webp` : undefined;
  }
  return url.toString();
}

/** Pictures that were uploaded with a message, or shown in its embeds. */
function getUploads(client: BroClient, message: Message) {
  return [
    ...message.embeds.map((e) => e.imageUrl).filter((v) => !!v),
    ...message.attachments.filter((a) => a.type.startsWith("image/")).map((a) => a.url),
  ].map((url): MediaMeta => ({ path: client.fileUrl(url!) }));
}

/** Pictures that a message links to. With `open`, links that don't look like a picture are checked too. */
async function getLinks(client: BroClient, message: Message, open: boolean) {
  const found: MediaMeta[] = [];
  for (const link of (message.content.match(linkRegex) ?? []).slice(0, MAX_LINKS)) {
    const path = await getMedia(link).catch(() => undefined);
    if (!path) continue;
    const { host, pathname, origin } = new URL(path);
    const isKnown =
      imageExtension.test(pathname) ||
      combined.includes(new URL(link).host) ||
      host === "c.tenor.com" ||
      (origin === client.url && pathname.startsWith("/api/files/"));
    if (!isKnown && !(open && (await request(new URL(path), ["image"], true).catch(() => undefined)))) continue;
    found.push({ path, fromText: link });
  }
  return found;
}

/** Every picture in one message. */
export async function detectInMessage(client: BroClient, message: Message): Promise<MediaMeta[]> {
  return [...getUploads(client, message), ...(await getLinks(client, message, true))];
}

/**
 * Finds the pictures a command could be about, best one first: the link it was given, the message
 * it replies to, the message itself, and otherwise the latest ones in the channel.
 */
export default async (client: BroClient, message: Message, link?: string): Promise<MediaMeta[]> => {
  if (link) {
    const path = await getMedia(client.fileUrl(link));
    if (path) return [{ path }];
  }

  const replied = await client.repliedTo(message);
  const media = [...(replied ? await detectInMessage(client, replied) : []), ...getUploads(client, message)];
  // A link next to another picture is more likely to be part of the text.
  if (media.length === 0) media.push(...(await getLinks(client, message, true)));
  if (media.length > 0) return media;

  for (const recent of await client.recentMessages(message.channelId)) {
    if (recent.id === message.id) continue;
    media.push(...getUploads(client, recent), ...(await getLinks(client, recent, false)));
    // The rest only matter if these turn out not to work.
    if (media.length >= 5) break;
  }
  return media.map(({ path }) => ({ path }));
};
