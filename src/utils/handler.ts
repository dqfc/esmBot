import { readdir } from "node:fs/promises";
import { relative, resolve } from "node:path";
import Command from "#cmd-classes/command.js";
import commandConfig from "#config/commands.json" with { type: "json" };
import type BroClient from "../bro/client.ts";
import type { BotCommand } from "../bro/types.ts";
import { aliases, categories, commands, paths } from "./collections.ts";
import { getString } from "./i18n.ts";
import { log } from "./logger.ts";
import { describeArguments, isPositional } from "./parseCommand.ts";
import type { CommandFlag, CommandsConfig, ExtCommand, Param } from "./types.ts";

const MAX_SUGGESTIONS = 50;
const MAX_SUGGESTION_LENGTH = 100;

let queryValue = 0;

const cmdPath = resolve(import.meta.dirname, "..", "..", "commands");

const { blacklist, suggested } = commandConfig as CommandsConfig;

/**
 * Load a command into memory.
 */
export async function load(command: string): Promise<
  | {
      props: ExtCommand;
      name: string;
    }
  | undefined
> {
  log("main", `Loading command from ${command}...`);
  const { default: props } = (await import(`${command}?v=${queryValue}`)) as { default: ExtCommand };
  queryValue++;

  const relPath = relative(cmdPath, command);
  const commandArray = relPath.split("/");
  const commandName = commandArray.at(-1)!.split(".")[0];
  const category = commandArray[0];
  const subPath = commandArray.slice(1, -1);

  if (!(props?.prototype instanceof Command)) {
    log("warn", `Command ${command} is invalid, skipping...`);
    return;
  }

  let fullCommandName = commandName;
  if (subPath.length > 0) fullCommandName = `${subPath.join(" ")} ${commandName}`;

  if (blacklist.includes(subPath[0]) || blacklist.includes(fullCommandName)) {
    log("warn", `Skipped loading blacklisted command ${command}...`);
    return;
  }

  props.init();
  props.baseCommand = false;
  props.category = category;
  props.params = parseFlags(props.flags);

  paths.set(fullCommandName, command);

  const subdir = relPath.split(".")[0];
  const resolved = resolve(cmdPath, subdir);

  let files;
  try {
    files = await readdir(resolved, {
      withFileTypes: true,
    });
  } catch {
    log("debug", `Could not find subcommand dir at ${resolved}`);
  }

  if (files) {
    props.baseCommand = true;
    props.flags = [];
    for (const file of files) {
      if (!file.isFile()) continue;
      const sub = await load(resolve(resolved, file.name));
      if (!sub) continue;
      props.flags.push({
        name: sub.name.split(" ").at(-1)!,
        type: "subcommand",
        description: sub.props.description,
        options: sub.props.flags,
      });
    }
  }

  commands.set(fullCommandName, props);

  const categoryCommands = categories.get(category) ?? new Set<string>();
  categoryCommands.add(fullCommandName);
  categories.set(category, categoryCommands);

  if (props.aliases) {
    for (const alias of props.aliases) {
      aliases.set(alias, fullCommandName);
      paths.set(alias, command);
    }
  }

  return {
    props,
    name: fullCommandName,
  };
}

/**
 * Convert command flags to params
 */
function parseFlags(flags: CommandFlag[]) {
  const params: Param[] = [];
  for (const flag of flags) {
    if (flag.type === "subcommand") {
      params.push({ name: flag.name, desc: flag.description, params: parseFlags(flag.options ?? []) });
    } else if (isPositional(flag)) {
      params.push(flag.required ? `<${flag.name}>` : `[${flag.name}]`);
    }
  }
  return params;
}

function clip(text: string) {
  return text.length > MAX_SUGGESTION_LENGTH ? `${text.slice(0, MAX_SUGGESTION_LENGTH - 1)}…` : text;
}

/** The list Bro app shows people while they type a slash. */
export function getSuggestions(): BotCommand[] {
  const list: BotCommand[] = [];
  for (const name of new Set(suggested)) {
    const fullName = aliases.get(name) ?? name;
    const command = commands.get(fullName);
    if (!command) {
      if (!blacklist.includes(name)) log("warn", `Can't suggest "${name}", because there's no such command.`);
      continue;
    }
    if (command.adminOnly) {
      log("warn", `"${name}" is only for the bot's owner, so it won't be suggested to everyone.`);
      continue;
    }
    list.push({
      name,
      usage: clip(describeArguments(command.flags)),
      description: clip(
        getString(`commands.descriptions.${fullName}`, { returnNull: true }) ??
          getString(`commands.flags.${fullName.split(" ").slice(0, -1).join(" ")}.${fullName.split(" ").at(-1)}`, {
            returnNull: true,
          }) ??
          command.description,
      ),
    });
  }
  if (list.length > MAX_SUGGESTIONS) {
    log("warn", `Bro app only takes ${MAX_SUGGESTIONS} suggested commands, so the last ones were left out.`);
  }
  return list.slice(0, MAX_SUGGESTIONS);
}

export async function sendSuggestions(client: BroClient) {
  log("info", "Sending the list of commands to Bro app...");
  await client.api.setCommands(commandConfig.types.application ? getSuggestions() : []);
}
