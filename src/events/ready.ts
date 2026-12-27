import { activityChanger, checkBroadcast } from "#utils/activity.js";
import { sendSuggestions } from "#utils/handler.js";
import { createPage, generateList } from "#utils/help.js";
import logger from "#utils/logger.js";
import { getEnv } from "#utils/runtime.js";
import { checkCall, players } from "#utils/soundplayer.js";
import type { EventParams } from "#utils/types.js";

const ACTIVITY_INTERVAL_MS = 15 * 60_000;

let ready = false;

export default async ({ client, database }: EventParams) => {
  if (ready) {
    logger.info("Connected to Bro app again.");
    // People could have left a call while the bot couldn't see it.
    for (const connection of players.values()) void checkCall(client, connection);
    return;
  }
  ready = true;

  try {
    await sendSuggestions(client);
  } catch (e) {
    logger.error(`Failed to send the list of commands to Bro app, so it won't suggest them: ${e}`);
  }

  // generate docs
  const docsOutput = getEnv("OUTPUT");
  if (docsOutput) {
    generateList();
    await createPage(docsOutput);
    logger.log("info", "The help docs have been generated.");
  }

  await checkBroadcast(client, database);
  await activityChanger(client);
  setInterval(() => activityChanger(client), ACTIVITY_INTERVAL_MS);

  logger.log("info", `Started esmBot as @${client.user.username}, in ${client.cache.servers.size} server(s).`);
};
