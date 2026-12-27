import Command from "#cmd-classes/command.js";
import commandsConfig from "#config/commands.json" with { type: "json" };
import { aliases, commands } from "#utils/collections.js";
import { getString } from "#utils/i18n.js";
import { invokeCommand } from "#utils/invoke.js";
import logger from "#utils/logger.js";
import {
  describeArguments,
  findCommand,
  matchTrigger,
  parseArguments,
  parseRaw,
  UsageError,
} from "#utils/parseCommand.js";
import { getEnv } from "#utils/runtime.js";
import type { EventParams } from "#utils/types.js";
import type { Message } from "../bro/types.ts";

/**
 * Runs when someone sends a message. Finds out if it's a command, and runs it.
 */
export default async ({ client, database }: EventParams, message: Message) => {
  // ignore the bot itself, notices from Bro app, webhooks and forwarded messages
  if (message.authorId === client.user.id || message.system || message.webhook || message.forwarded) return;
  if (message.content === "") return;

  const channel = client.cache.channel(message.channelId);
  const author = client.cache.users.get(message.authorId);
  // ignore other bots
  if (!channel || !author || author.isBot) return;

  const server = client.cache.serverOf(channel.id);
  const defaultPrefix = getEnv("PREFIX") ?? "&";
  const { classic, application } = commandsConfig.types;
  const trigger = {
    username: client.user.username,
    dm: channel.type === "dm" && !channel.group,
    slash: application,
    classic,
  };

  // Looking up the prefix is only needed if the message didn't turn out to be a command without it.
  let guildDB = undefined;
  let input = matchTrigger(message.content, { ...trigger, prefix: "" });
  if (input === undefined && classic) {
    if (server && database) guildDB = await database.getGuild(server.id);
    input = matchTrigger(message.content, { ...trigger, prefix: guildDB?.prefix ?? defaultPrefix });
  } else if (trigger.dm && classic && message.content.startsWith(defaultPrefix)) {
    input = message.content.slice(defaultPrefix.length).trim();
  }
  if (!input) return;

  // check if command exists and if it's enabled
  const found = findCommand(input, commands, aliases);
  if (!found) return;
  const { name: cmdName, command: cmd, rest, word } = found;
  if (!(cmd.prototype instanceof Command)) return;

  const reply = (content: string) => client.send(channel.id, { content }, message.id);
  const fail = (e: unknown) => logger.error(`Couldn't answer a command: ${e}`);

  // block certain commands from running in DMs
  if (!cmd.directAllowed && !server) return void (await reply(getString("guildOnly")).catch(fail));
  if (cmd.dbRequired && !database) return void (await reply(getString("noDatabase")).catch(fail));

  // don't run if message is in a disabled channel
  if (server && database) {
    guildDB ??= await database.getGuild(server.id);
    const baseName = cmdName.split(" ")[0];
    if (guildDB.disabled.includes(channel.id) && baseName !== "channel") return;
    if ([word, baseName, cmdName].some((v) => guildDB!.disabled_commands.includes(v))) return;
  }

  // actually run the command
  if (getEnv("DISABLE_CMD_LOG") !== "true") {
    logger.log("log", `${author.username} (${author.id}) ran command ${cmdName}`);
  }

  const prefix = application ? "/" : (guildDB?.prefix ?? defaultPrefix);
  let parsed;
  try {
    parsed = cmd.rawArgs ? parseRaw(rest) : parseArguments(rest, cmd.flags);
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    const usage = getString("usage.usage", {
      params: { usage: `${prefix}${cmdName} ${describeArguments(cmd.flags)}`.trim(), help: `${prefix}help ${cmdName}` },
    });
    await reply(`${getString(e.key, { params: e.params })}\n${usage}`).catch(fail);
    return;
  }

  await invokeCommand(new cmd(client, database, { cmdName, message, channel, author, parsed, prefix }));
};
