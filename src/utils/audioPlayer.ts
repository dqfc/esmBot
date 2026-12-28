import { spawn, type ChildProcessByStdio } from "node:child_process";
import { EventEmitter } from "node:events";
import type { Readable } from "node:stream";
import { type AudioInput, networkArgs } from "./audioSource.ts";
import OggOpusReader from "./oggOpus.ts";

const FRAME_MS = 20;
// ffmpeg is much faster than real time, so it's held back once this much is ready.
const BUFFER_HIGH = 15_000 / FRAME_MS;
const BUFFER_LOW = 5_000 / FRAME_MS;
const MAX_ERROR_LENGTH = 10_000;

/** Finds the reason in FFmpeg's messages. The addresses in them are long, and can hold keys. */
export function readError(output: string) {
  const line = output.trim().split("\n").at(-1) ?? "";
  return line
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^(\s*\[[^\]]* @ [^\]]*\])+/, "")
    .replace(/^[\s:]+/, "")
    .trim();
}

interface PlayerEvents {
  /** The song played to the end, or was skipped. */
  end: [];
  error: [error: Error];
}

type Decoder = ChildProcessByStdio<null, Readable, Readable>;

/** Turns anything ffmpeg can read into Opus, and hands it out at the speed it should be heard. */
export default class AudioPlayer extends EventEmitter<PlayerEvents> {
  paused = false;
  /** From 0 to 100. */
  volume = 100;
  private send: (opus: Buffer) => void;
  private input: AudioInput | undefined;
  private decoder: Decoder | undefined;
  private frames: Buffer[] = [];
  private decoded = false;
  private failure: Error | undefined;
  private startedAt = 0;
  private played = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private nextFrameAt = 0;

  constructor(send: (opus: Buffer) => void) {
    super();
    this.send = send;
  }

  get playing() {
    return !!this.input;
  }

  /** How far into the song it is, in milliseconds. */
  get position() {
    return this.startedAt + this.played * FRAME_MS;
  }

  play(input: AudioInput) {
    this.clear();
    this.input = input;
    this.decode(0);
    this.schedule();
  }

  seek(position: number) {
    if (!this.input) return;
    this.decode(position);
    this.schedule();
  }

  setVolume(volume: number) {
    this.volume = volume;
    // Starts again from the same spot with the new volume. A live stream carries on from now.
    if (this.input) this.seek(this.position);
  }

  setPaused(paused: boolean) {
    if (this.paused === paused) return;
    this.paused = paused;
    this.schedule();
  }

  /** Ends the current song as if it was over. */
  skip() {
    if (!this.input) return;
    this.clear();
    this.paused = false;
    this.emit("end");
  }

  destroy() {
    this.clear();
    this.removeAllListeners();
  }

  private clear() {
    clearTimeout(this.timer);
    this.stopDecoder();
    this.input = undefined;
  }

  private stopDecoder() {
    const decoder = this.decoder;
    this.decoder = undefined;
    decoder?.kill("SIGKILL");
    this.frames = [];
  }

  private decode(position: number) {
    this.stopDecoder();
    const { url, headers, live, direct } = this.input!;
    this.startedAt = position;
    this.played = 0;
    this.decoded = false;
    this.failure = undefined;

    const decoder: Decoder = spawn(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-nostdin",
        ...networkArgs(headers, direct),
        "-reconnect",
        "1",
        "-reconnect_streamed",
        "1",
        "-reconnect_delay_max",
        "5",
        ...(position > 0 && !live ? ["-ss", (position / 1000).toFixed(3)] : []),
        "-i",
        url,
        "-map",
        "0:a:0",
        "-vn",
        "-sn",
        "-dn",
        "-af",
        `volume=${this.volume / 100}`,
        "-ac",
        "2",
        "-ar",
        "48000",
        "-c:a",
        "libopus",
        "-b:a",
        "96k",
        "-frame_duration",
        String(FRAME_MS),
        "-page_duration",
        String(FRAME_MS * 1000),
        "-f",
        "ogg",
        "pipe:1",
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    this.decoder = decoder;
    const reader = new OggOpusReader();
    let errors = "";

    decoder.stdout.on("data", (chunk: Buffer) => {
      if (this.decoder !== decoder) return;
      try {
        this.frames.push(...reader.push(chunk));
      } catch (e) {
        this.failure = e as Error;
        decoder.kill("SIGKILL");
      }
      if (this.frames.length > BUFFER_HIGH) decoder.stdout.pause();
    });
    decoder.stderr.on("data", (chunk: Buffer) => {
      if (errors.length < MAX_ERROR_LENGTH) errors += chunk.toString();
    });
    decoder.on("error", (e) => {
      if (this.decoder !== decoder) return;
      this.failure = (e as NodeJS.ErrnoException).code === "ENOENT" ? new Error("ffmpeg isn't installed") : e;
      this.decoded = true;
    });
    decoder.on("close", (code) => {
      if (this.decoder !== decoder) return;
      this.decoded = true;
      // A song that breaks off near the end has still been heard, so only a complete failure counts.
      if (code && !this.failure && this.played === 0 && this.frames.length === 0) {
        this.failure = new Error(readError(errors) || `ffmpeg stopped with code ${code}`);
      }
    });
  }

  private schedule() {
    clearTimeout(this.timer);
    if (this.paused || !this.input) return;
    this.nextFrameAt = performance.now();
    this.tick();
  }

  private tick() {
    while (performance.now() >= this.nextFrameAt) {
      const frame = this.frames.shift();
      if (!frame) {
        if (this.decoded) return this.finish();
        // Nothing's ready yet, so the song is late rather than behind.
        this.nextFrameAt = performance.now() + FRAME_MS;
        break;
      }
      this.send(frame);
      this.played++;
      this.nextFrameAt += FRAME_MS;
    }
    if (this.frames.length < BUFFER_LOW) this.decoder?.stdout.resume();
    this.timer = setTimeout(() => this.tick(), Math.max(1, this.nextFrameAt - performance.now()));
  }

  private finish() {
    const { failure } = this;
    this.clear();
    if (failure) this.emit("error", failure);
    else this.emit("end");
  }
}
