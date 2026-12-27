import { Buffer } from "node:buffer";
import Command from "#cmd-classes/command.js";
import type { OutgoingMessage } from "../bro/types.ts";
import logger from "./logger.ts";
import { getEnv } from "./runtime.ts";
import { clean } from "./sanitize.ts";

const DEFAULT_SUPPORT_URL = "https://github.com/dqfc/esmBot/issues";

/** Adds how to write the command, if the answer is about something that was left out. */
function withUsage(command: Command, content: string) {
  const { message, success } = command;
  const isBase = (command.constructor as typeof Command & { baseCommand?: boolean }).baseCommand;
  if (isBase ? success && command.args.length > 0 : !command.missingArguments) return content;
  // It got what it needed from there instead.
  if (success && (message.attachments.length || message.replyTo)) return content;
  return `${content}\n${command.usage}`;
}

/**
 * Runs a command and sends its result or error.
 */
export async function invokeCommand(command: Command) {
  try {
    if (command.database) {
      void command.database
        .addCount(command.cmdName.split(" ")[0])
        .catch((e) => logger.error(`Failed to add count to database: ${e}`));
    }
    const result = await command.run();

    let res;
    if (result !== undefined) {
      const message: OutgoingMessage = typeof result === "string" ? { content: withUsage(command, result) } : result;
      const ephemeral =
        command.success &&
        ((command.constructor as typeof Command).ephemeral || !!command.getOptionBoolean("ephemeral"));
      res = await command.reply(message, { ephemeral });
    } else {
      logger.debug(`Command ${command.cmdName} had nothing to say`);
    }

    await command.finalize(res);
  } catch (e) {
    const error = e as Error;
    logger.error(
      `Error occurred in command ${command.cmdName} with arguments "${command.text}": ${error.stack || error}`,
    );
    try {
      await command.reply({
        content: `${command.getString("error")} ${getEnv("SUPPORT_URL") || DEFAULT_SUPPORT_URL}`,
        files: [
          {
            contents: Buffer.from(clean(error)),
            name: "error.txt",
          },
        ],
      });
    } catch (err) {
      logger.error(
        `While attempting to send the previous error message, another error occurred: ${(err as Error).stack || err}`,
      );
    }
  }
}
