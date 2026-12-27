import { execFile } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { promisify } from "node:util";
import logger from "./logger.ts";
import { resolveURL } from "./media.ts";
import { getEnv } from "./runtime.ts";

const run = promisify(execFile);

const TIMEOUT_MS = 45_000;
const MAX_OUTPUT = 64 * 1024 * 1024;
const MAX_PLAYLIST = 500;
// The links yt-dlp finds stop working after a while.
const INPUT_MAX_AGE_MS = 30 * 60_000;

const audioExtensions = new Set(
  "mp3 m4a aac ogg oga opus flac wav wma aiff aif mp4 m4v mov webm mkv mka mod xm it s3m".split(" "),
);
// Leaves out playlists, which could otherwise point ffmpeg at anything on the bot's own network.
const directFormats =
  "mp3,aac,ogg,flac,wav,aiff,asf,mov,mp4,m4a,matroska,webm,libopenmpt,libgme,ac3,eac3,amr,caf,w64,au";

/** Something ffmpeg can open. */
export interface AudioInput {
  url: string;
  headers?: Record<string, string>;
  live?: boolean;
  /** It's a plain link to a file, rather than something yt-dlp found. */
  direct?: boolean;
}

export interface Track {
  /** The page or file it came from. */
  uri: string;
  title: string;
  author: string;
  /** In milliseconds. 0 for a live stream. */
  length: number;
  live: boolean;
  input?: AudioInput & { found: number };
}

export interface Resolved {
  type: "track" | "search" | "playlist";
  name?: string;
  tracks: Track[];
}

export class ToolMissingError extends Error {}

interface YtDlpInfo {
  _type?: string;
  title?: string;
  uploader?: string;
  channel?: string;
  artist?: string;
  duration?: number;
  is_live?: boolean;
  live_status?: string;
  webpage_url?: string;
  url?: string;
  http_headers?: Record<string, string>;
  entries?: (YtDlpInfo | null)[];
}

const searches: Record<string, string> = {
  "ytsearch:": "ytsearch1:",
  "ytmsearch:": "ytsearch1:",
  "scsearch:": "scsearch1:",
};

/** The prefixes that pick where to search. */
export const searchPrefixes = Object.keys(searches);

export function networkArgs(headers?: Record<string, string>, direct = false) {
  const args = ["-protocol_whitelist", "http,https,tcp,tls,crypto,httpproxy"];
  if (direct) args.push("-format_whitelist", directFormats);
  if (headers) {
    const lines = Object.entries(headers).map(([k, v]) => `${k}: ${v}`.replace(/[\r\n]/g, ""));
    args.push("-headers", `${lines.join("\r\n")}\r\n`);
  }
  return args;
}

// YouTube needs something that can run JavaScript. yt-dlp only looks for Deno by itself, but Node.js is already here.
const jsRuntime = process.versions.deno || process.versions.bun ? [] : ["--js-runtimes", `node:${process.execPath}`];

const noCookiesRegex =
  /could not find \S+ cookies database|could not copy \S+ cookie database|cookies database.*not found/i;

/** Set once it turns out there are none, so it doesn't look for them again with every song. */
let cookiesMissing = false;

async function ytDlp(target: string, ...args: string[]): Promise<YtDlpInfo> {
  // Signed-in cookies get around most of YouTube's "confirm you're not a bot" errors.
  const browser = getEnv("YTDLP_COOKIES_FROM_BROWSER") ?? "firefox";
  const start = (cookies: string[]) =>
    run(
      getEnv("YTDLP_PATH") || "yt-dlp",
      [
        "--ignore-config",
        "--no-warnings",
        "--dump-single-json",
        "--format",
        "bestaudio/best",
        // The generic one opens any address at all, including ones on the bot's own network.
        "--use-extractors",
        "default,-generic",
        ...jsRuntime,
        ...cookies,
        ...args,
        "--",
        target,
      ],
      { timeout: TIMEOUT_MS, maxBuffer: MAX_OUTPUT },
    );
  try {
    const useCookies = browser && !cookiesMissing;
    const { stdout } = await start(useCookies ? ["--cookies-from-browser", browser] : []).catch((e) => {
      if (!useCookies || !noCookiesRegex.test(String(e.stderr))) throw e;
      cookiesMissing = true;
      logger.warn(
        `yt-dlp couldn't find any cookies from ${browser}, so it's going on without them. Set YTDLP_COOKIES_FROM_BROWSER to change where it looks, then run the soundreload command.`,
      );
      return start([]);
    });
    return JSON.parse(stdout);
  } catch (e) {
    const { code, stderr } = e as { code?: unknown; stderr?: string };
    if (code === "ENOENT") throw new ToolMissingError("yt-dlp isn't installed");
    // The error itself has the whole command in it, which is no use to anyone in the chat.
    const reason = stderr?.match(/^ERROR: (.+)/m)?.[1];
    throw reason ? new Error(reason.replace(/\. Use --cookies.*/, "")) : e;
  }
}

function toTrack(info: YtDlpInfo, withInput: boolean): Track {
  const live = !!info.is_live || info.live_status === "is_live";
  const track: Track = {
    uri: info.webpage_url ?? info.url ?? "",
    title: info.title ?? "",
    author: info.artist ?? info.channel ?? info.uploader ?? "",
    length: live ? 0 : Math.round((info.duration ?? 0) * 1000),
    live,
  };
  if (withInput && info.url) track.input = { url: info.url, headers: info.http_headers, live, found: Date.now() };
  return track;
}

async function resolveDirect(url: URL): Promise<Track> {
  const final = await resolveURL(url);
  const { stdout } = await run(
    "ffprobe",
    [
      "-v",
      "error",
      ...networkArgs(undefined, true),
      "-select_streams",
      "a:0",
      "-show_entries",
      "stream=codec_type:format=duration:format_tags=title,artist",
      "-of",
      "json",
      final,
    ],
    { timeout: TIMEOUT_MS },
  );
  const info = JSON.parse(stdout) as {
    streams?: unknown[];
    format?: { duration?: string; tags?: Record<string, string> };
  };
  if (!info.streams?.length) throw new Error("There's no sound in that file");
  const tags = Object.fromEntries(Object.entries(info.format?.tags ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  const length = Math.round(Number(info.format?.duration ?? 0) * 1000) || 0;
  return {
    uri: url.toString(),
    title: tags.title ?? decodeURIComponent(path.posix.basename(url.pathname)),
    author: tags.artist ?? "",
    length,
    live: false,
    input: { url: final, direct: true, found: Date.now() },
  };
}

/**
 * Finds what someone asked to play: a link to a file, a page yt-dlp knows, or words to search for.
 * `name` is what an uploaded file is called.
 */
export async function resolve(query: string, name?: string): Promise<Resolved | undefined> {
  const prefix = searchPrefixes.find((p) => query.startsWith(p));
  const url = !prefix && /^https?:\/\//i.test(query) && URL.canParse(query) ? new URL(query) : undefined;

  if (!url) {
    const words = (prefix ? query.slice(prefix.length) : query).trim();
    if (!words) return;
    const found = (await ytDlp(searches[prefix ?? "ytsearch:"] + words, "--flat-playlist")).entries?.[0];
    return found ? { type: "search", tracks: [toTrack(found, false)] } : undefined;
  }

  const isFile = !!name || audioExtensions.has(path.posix.extname(url.pathname).slice(1).toLowerCase());
  const direct = async (): Promise<Resolved> => {
    const track = await resolveDirect(url);
    if (name) track.title = name;
    return { type: "track", tracks: [track] };
  };
  if (isFile) return direct();

  let info: YtDlpInfo;
  try {
    info = await ytDlp(url.toString(), "--flat-playlist", "--playlist-end", String(MAX_PLAYLIST));
  } catch (e) {
    // Not a site it knows, but it could still be a file without the usual ending.
    try {
      return await direct();
    } catch {
      if (e instanceof ToolMissingError) throw e;
      return;
    }
  }
  if (info.entries) {
    const tracks = info.entries.filter((v) => v !== null).map((v) => toTrack(v, false));
    return tracks.length ? { type: "playlist", name: info.title, tracks } : undefined;
  }
  return { type: "track", tracks: [toTrack(info, true)] };
}

/** Gets a link ffmpeg can play right now. */
export async function open(track: Track): Promise<AudioInput> {
  if (track.input && Date.now() - track.input.found < INPUT_MAX_AGE_MS) return track.input;
  if (track.input?.direct) {
    const fresh = await resolveDirect(new URL(track.uri));
    track.input = fresh.input;
    return fresh.input!;
  }
  const info = await ytDlp(track.uri, "--no-playlist");
  const fresh = toTrack(info, true);
  if (!fresh.input) throw new Error("There's nothing to play there");
  track.input = fresh.input;
  // Lists only have the basics, so this is a chance to fill in the rest.
  track.title ||= fresh.title;
  track.author ||= fresh.author;
  track.length ||= fresh.length;
  track.live = fresh.live;
  return fresh.input;
}

/** Which of the programs needed for sound are there. */
export async function checkTools() {
  cookiesMissing = false;
  const works = (command: string, arg: string) =>
    run(command, [arg], { timeout: TIMEOUT_MS }).then(
      () => true,
      () => false,
    );
  const [ffmpeg, ytdlp] = await Promise.all([
    works("ffmpeg", "-version"),
    works(getEnv("YTDLP_PATH") || "yt-dlp", "--version"),
  ]);
  return { ffmpeg, ytdlp };
}
