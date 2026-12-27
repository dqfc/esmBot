import Call from "../bro/call.ts";
import type BroClient from "../bro/client.ts";
import type { Channel, Message, OutgoingMessage, Server, User } from "../bro/types.ts";
import AudioPlayer from "./audioPlayer.ts";
import { checkTools, open, resolve, type Resolved, ToolMissingError, type Track } from "./audioSource.ts";
import { getString } from "./i18n.ts";
import logger from "./logger.ts";
import { formatDuration, random } from "./misc.ts";
import { getEnv } from "./runtime.ts";
import { clean } from "./sanitize.ts";

const REJOIN_WAIT_MS = 10_000;
const MAX_SKIP_VOTES = 3;
// One song that won't play is skipped, but more in a row means something's wrong with all of them.
const MAX_FAILURES = 3;

export type SoundPlayer = {
  player: AudioPlayer;
  call: Call;
  /** A user ID. */
  host: string;
  voiceChannel: Channel;
  server: string;
  /** Where the music was started from, and where updates go. */
  originalChannel: string;
  loop: boolean;
  shuffle: boolean;
  playMessage?: Message;
  /** The track `playMessage` is about. */
  announced?: Track;
  locale: string;
  /** Goes up with each song, so a slow lookup for an old one can be ignored. */
  turn: number;
  /** Songs in a row that didn't play. */
  failures: number;
};

export type SkipVotes = { ids: Set<string>; max: number };

/** All three are by server ID. */
export const players = new Map<string, SoundPlayer>();
export const queues = new Map<string, Track[]>();
export const skipVotes = new Map<string, SkipVotes>();

/** Servers with a call being joined, so two people can't start two at once. */
const joining = new Map<string, Promise<SoundPlayer>>();
/** Servers where everyone, or the host, just left. */
const waiting = new Set<string>();

type Options = {
  channel: Channel;
  server: Server;
  member: User;
  locale: string;
  /** What an uploaded file is called. */
  name?: string;
};

/** People who count, so not bots. */
export function listeners(client: BroClient, connection: SoundPlayer) {
  return client.cache.inCall(connection.voiceChannel.id).filter((u) => !u.isBot);
}

/** Checks again for the programs music needs. Returns the ones that are missing. */
export async function reload() {
  const { ffmpeg, ytdlp } = await checkTools();
  const missing = [];
  if (!ffmpeg) missing.push("ffmpeg");
  if (!ytdlp) missing.push("yt-dlp");
  return missing;
}

function join(client: BroClient, voiceChannel: Channel, options: Options): Promise<SoundPlayer> {
  const { id } = options.server;
  const existing = players.get(id);
  if (existing) return Promise.resolve(existing);
  const pending = joining.get(id);
  if (pending) return pending;

  const start = async () => {
    const call = new Call({ url: client.url, token: client.token, api: client.api, channelId: voiceChannel.id });
    call.on("error", (e) => logger.warn(`Trouble with someone's connection in ${voiceChannel.name}: ${e.message}`));
    await call.join();
    const player = new AudioPlayer((opus) => call.sendFrame(opus));
    const connection: SoundPlayer = {
      player,
      call,
      host: options.member.id,
      voiceChannel,
      server: id,
      originalChannel: options.channel.id,
      loop: false,
      shuffle: false,
      locale: options.locale,
      turn: 0,
      failures: 0,
    };
    call.on("ended", (reason) => {
      logger.info(`Left the call in ${voiceChannel.name}: ${reason}`);
      void endSession(client, connection);
    });
    player.on("end", () => {
      connection.failures = 0;
      void nextSong(client, connection);
    });
    player.on("error", (e) => void handleError(client, connection, e));
    players.set(id, connection);
    return connection;
  };
  const promise = start().finally(() => joining.delete(id));
  joining.set(id, promise);
  return promise;
}

export async function play(
  client: BroClient,
  query: string,
  options: Options,
): Promise<{ success: boolean; content?: string }> {
  const string = (key: string, params?: Record<string, string>) => getString(key, { locale: options.locale, params });
  const fail = (key: string) => ({ success: false, content: string(key) });

  const voiceChannel = client.cache.voiceChannelOf(options.member.id, options.server);
  if (!voiceChannel) return fail("sound.noVoiceState");

  let found: Resolved | undefined;
  try {
    found = await resolve(query, options.name);
  } catch (e) {
    logger.error(`Couldn't look up something to play: ${e}`);
    return fail(e instanceof ToolMissingError ? "sound.notSetUp" : "sound.noSong");
  }
  if (!found) return fail("sound.noSong");

  let connection: SoundPlayer;
  try {
    connection = await join(client, voiceChannel, options);
  } catch (e) {
    logger.error(`Couldn't join a call: ${e}`);
    return fail("sound.cantJoin");
  }

  const queue = queues.get(options.server.id) ?? [];
  const busy = queue.length > 0;
  queue.push(...found.tracks);
  queues.set(options.server.id, queue);
  if (!busy) {
    void startSong(client, connection);
    return { success: true };
  }
  return {
    success: true,
    content: string("sound.addedToQueue", {
      name: found.name?.trim() || found.tracks[0].title.trim() || string("sound.blank"),
      type: found.type === "playlist" ? "playlist" : "track",
    }),
  };
}

function nowPlaying(connection: SoundPlayer, track: Track): OutgoingMessage {
  const string = (key: string) => getString(key, { locale: connection.locale });
  return {
    embeds: [
      {
        color: 0xff0000,
        author: { name: string("sound.nowPlaying") },
        fields: [
          { name: `ℹ️ ${string("sound.title")}`, value: clean(track.title, [], true).trim() || string("sound.blank") },
          {
            name: `🎤 ${string("sound.artist")}`,
            value: clean(track.author, [], true).trim() || string("sound.blank"),
          },
          { name: `💬 ${string("sound.channel")}`, value: connection.voiceChannel.name },
          progress(connection.player.position, track),
        ],
      },
    ],
  };
}

/** The line that shows how far along a song is. */
export function progress(position: number, track: Track) {
  const parts = track.length ? Math.min(10, Math.floor((position / track.length) * 10)) : 0;
  return {
    name: `${"▬".repeat(parts)}🔘${"▬".repeat(10 - parts)}`,
    value: `${formatDuration(position)}/${track.length ? formatDuration(track.length) : "∞"}`,
  };
}

/** Plays whatever is first in the queue. */
async function startSong(client: BroClient, connection: SoundPlayer) {
  const track = queues.get(connection.server)?.[0];
  if (!track) return;
  const turn = ++connection.turn;
  skipVotes.delete(connection.server);
  try {
    const input = await open(track);
    if (players.get(connection.server) !== connection || connection.turn !== turn) return;
    connection.player.play(input);
  } catch (e) {
    if (players.get(connection.server) !== connection || connection.turn !== turn) return;
    await handleError(client, connection, e as Error);
    return;
  }
  if (connection.announced === track) return;
  const old = connection.playMessage;
  connection.announced = track;
  connection.playMessage = undefined;
  try {
    const message = await client.send(connection.originalChannel, nowPlaying(connection, track));
    // It could have been stopped or skipped while that was sending.
    if (players.get(connection.server) === connection && connection.announced === track) {
      connection.playMessage = message;
    } else await client.delete(message);
  } catch (e) {
    logger.warn(`Couldn't post what's playing: ${e}`);
  }
  if (old) await client.delete(old).catch(() => {});
}

/** Moves the queue along once a song is over. */
async function nextSong(client: BroClient, connection: SoundPlayer) {
  if (players.get(connection.server) !== connection) return;
  const queue = queues.get(connection.server) ?? [];
  const finished = queue.shift();
  if (connection.loop && finished) queue.push(finished);
  if (connection.shuffle && queue.length > 1) {
    queue.unshift(queue.splice(Math.floor(Math.random() * queue.length), 1)[0]);
  }
  if (queue.length) return startSong(client, connection);
  if (getEnv("STAYVC") !== "true") return endSession(client, connection);
  connection.announced = undefined;
  await deletePlayMessage(client, connection);
}

/** Skips the current song, even one that's still loading. */
export async function skip(client: BroClient, connection: SoundPlayer) {
  if (connection.player.playing) connection.player.skip();
  else await nextSong(client, connection);
}

/** How many votes it takes to skip a song. */
export function votesNeeded(client: BroClient, connection: SoundPlayer) {
  return Math.max(1, Math.min(MAX_SKIP_VOTES, listeners(client, connection).length));
}

async function deletePlayMessage(client: BroClient, connection: SoundPlayer) {
  const message = connection.playMessage;
  connection.playMessage = undefined;
  if (message) await client.delete(message).catch(() => {});
}

/** Leaves the call and forgets the queue. Returns false if that had already happened. */
export async function leaveChannel(client: BroClient, connection: SoundPlayer) {
  if (players.get(connection.server) !== connection) return false;
  players.delete(connection.server);
  queues.delete(connection.server);
  skipVotes.delete(connection.server);
  connection.player.destroy();
  connection.call.leave();
  await deletePlayMessage(client, connection);
  return true;
}

/** Ends the music without anyone asking for it, and says so. */
export async function endSession(client: BroClient, connection: SoundPlayer) {
  if (!(await leaveChannel(client, connection))) return;
  await update(
    client,
    connection,
    getString("sound.endedInChannel", {
      locale: connection.locale,
      params: { channel: connection.voiceChannel.name },
    }),
  );
}

async function handleError(client: BroClient, connection: SoundPlayer, error: Error) {
  logger.error(`Couldn't play something: ${error.stack ?? error}`);
  if (players.get(connection.server) !== connection) return;
  const reason = clean(error.message, [], false).slice(0, 500);
  const content = `${getString("sound.error", { locale: connection.locale })}\n\`\`\`\n${reason}\n\`\`\``;

  const queue = queues.get(connection.server) ?? [];
  if (++connection.failures < MAX_FAILURES && queue.length > 1) {
    // Even with the loop on, there's no point in coming back to it.
    queue.shift();
    await Promise.all([update(client, connection, content), startSong(client, connection)]);
    return;
  }
  if (await leaveChannel(client, connection)) await update(client, connection, content);
}

async function update(client: BroClient, connection: SoundPlayer, content: string) {
  return client.send(connection.originalChannel, { content: `🔊 ${content}` }).catch((e) => {
    logger.warn(`Couldn't post an update about the music: ${e}`);
  });
}

/** Waits a little for someone to come back into the call. Without a `userId`, anyone will do. */
function waitForRejoin(client: BroClient, connection: SoundPlayer, userId?: string): Promise<User | undefined> {
  return new Promise((done) => {
    const check = () => {
      const here = listeners(client, connection);
      const user = userId ? here.find((u) => u.id === userId) : (here.find((u) => u.id === connection.host) ?? here[0]);
      if (user) finish(user);
    };
    const finish = (user?: User) => {
      clearTimeout(timer);
      client.off("voice_join", check);
      client.off("ready", check);
      done(user);
    };
    const timer = setTimeout(finish, REJOIN_WAIT_MS);
    client.on("voice_join", check);
    client.on("ready", check);
  });
}

/** Someone may have left a call the bot is playing in. Makes sure it still has a host, and people to hear it. */
export async function checkCall(client: BroClient, connection: SoundPlayer) {
  if (waiting.has(connection.server)) return;
  const here = listeners(client, connection);
  if (here.some((u) => u.id === connection.host)) return;

  const string = (key: string, params?: Record<string, string>) =>
    `🔊 ${getString(key, { locale: connection.locale, params })}`;
  const empty = here.length === 0;
  waiting.add(connection.server);
  try {
    const wasPaused = connection.player.paused;
    if (empty) connection.player.setPaused(true);
    const [message, returned] = await Promise.all([
      client
        .send(connection.originalChannel, {
          content: string(empty ? "sound.waitingForSomeone" : "sound.waitingForHost"),
        })
        .catch(() => undefined),
      waitForRejoin(client, connection, empty ? undefined : connection.host),
    ]);
    const forget = async () => {
      if (message) await client.delete(message).catch(() => {});
    };
    // Someone stopped the music in the meantime.
    if (players.get(connection.server) !== connection) return await forget();

    const host = returned ?? random(listeners(client, connection));
    if (!host) {
      await forget();
      return await endSession(client, connection);
    }
    if (empty && !wasPaused) connection.player.setPaused(false);
    if (host.id === connection.host) return await forget();
    connection.host = host.id;
    if (message) {
      await client
        .edit(message, { content: string("sound.newHost", { member: `@${host.username}` }) })
        .catch((e) => logger.warn(`Couldn't say who the new host is: ${e}`));
    }
  } finally {
    waiting.delete(connection.server);
  }
}

/** Leaves every call, for when the bot shuts down. */
export function leaveAll() {
  for (const { player, call } of players.values()) {
    player.destroy();
    call.leave();
  }
  players.clear();
  queues.clear();
}
