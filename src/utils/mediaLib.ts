import { Buffer } from "node:buffer";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import process from "node:process";
import { getEnv } from "./runtime.ts";
import type { MediaParams, MediaTypes } from "./types.ts";

export interface FuncObject {
  name: string;
  input: boolean;
  anim?: boolean;
}

export interface MediaLib {
  funcs: {
    image: FuncObject[];
  };

  process(
    type: MediaTypes,
    cmd: string,
    params: MediaParams["params"],
    input: {
      data?: ArrayBuffer;
      type?: string;
    },
  ): Promise<{ data: Buffer; type: string }>;
  /** Set when built with the downloaded copy of libvips. */
  bundledVips?: boolean;
  init(): {
    image?: string[];
  };
  shutdown(): void;
  trim(): number;
}

const nodeRequire = createRequire(import.meta.url);
const debug = getEnv("DEBUG");
const relPath = `../../build/${debug && debug === "true" ? "Debug" : "Release"}/esmbmedia.node`;

export const media = nodeRequire(relPath) as MediaLib;

// That copy keeps its font settings to itself, and only reads them from here.
if (media.bundledVips) {
  process.env.FONTCONFIG_PATH ??= resolve(import.meta.dirname, "../../assets/fonts");
  process.env.FONTCONFIG_FILE ??= "bundled.conf";
}
