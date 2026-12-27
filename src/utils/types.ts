import type Command from "#cmd-classes/command.js";
import type BroClient from "../bro/client.ts";
import type { DatabasePlugin } from "../database.ts";

/** The ID columns were made for Discord servers, channels and users. They hold Bro app IDs now. */
export interface DBGuild {
  guild_id: string;
  prefix: string;
  disabled: string[];
  disabled_commands: string[];
  tag_roles: string[];
}

export interface Tag {
  name: string;
  content: string;
  author: string;
}

export interface Count {
  command: string;
  count: number;
}

export interface CommandsConfig {
  types: {
    /** Commands with the server's prefix or a mention, and plain ones in DMs */
    classic: boolean;
    /** Commands that start with a slash */
    application: boolean;
  };
  blacklist: string[];
  /** The commands Bro app suggests while people type. It takes up to 50. */
  suggested: string[];
}

export type ExtCommand = {
  baseCommand: boolean;
  category: string;
  params: Param[];
} & typeof Command;

export type CommandFlagType =
  | "string"
  | "integer"
  | "number"
  | "boolean"
  | "user"
  | "role"
  | "channel"
  | "attachment"
  | "subcommand";

export interface CommandFlag {
  name: string;
  type: CommandFlagType;
  description: string;
  required?: boolean;
  /** Can be written without its name, straight after the command. Doesn't apply to booleans. */
  classic?: boolean;
  choices?: { name: string; value: string }[];
  minValue?: number;
  maxValue?: number;
  maxLength?: number;
  /** What a subcommand takes. */
  options?: CommandFlag[];
}

export type Param =
  | {
      name: string;
      desc: string;
      params: Param[];
    }
  | string;

export const mediaTypes = ["image"] as const;
export type MediaTypes = (typeof mediaTypes)[number];

export interface MediaParams {
  cmd: string;
  params: {
    [key: string]: string | number | boolean;
  };
  id: string;
  inputs: MediaMeta[];
}

export interface MediaMeta {
  path: string;
  /** Set if it came from a link in the text of the command itself. This is that link, as it was written. */
  fromText?: string;
}

export interface JobOutput {
  buffer: Buffer;
  type: string;
}

export interface MediaFormats {
  image?: {
    [cmd: string]: string[];
  };
}

export interface MediaFuncs {
  image?: string[];
}

export interface MediaFuncTypes {
  [cmd: string]: MediaTypes[];
}

export interface SearXNGResults {
  query: string;
  results: {
    author?: string;
    img_src?: string;
    title: string;
    url: string;
  }[];
}

export interface EventParams {
  client: BroClient;
  database: DatabasePlugin | undefined;
}

export function isError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error;
}
