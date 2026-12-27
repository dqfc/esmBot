import commandsConfig from "#config/commands.json" with { type: "json" };
import messagesConfig from "#config/messages.json" with { type: "json" };
import type BroClient from "../bro/client.ts";
import type { Status } from "../bro/types.ts";
import type { DatabasePlugin } from "../database.ts";
import logger from "./logger.ts";
import { random } from "./misc.ts";

// Bro app cuts off anything longer.
const MAX_STATUS_LENGTH = 100;

let broadcast = false;

const statuses = ["online", "dnd", "idle", "bro"];

type StatusMessage = string | { name: string; status?: string };

async function setStatus(client: BroClient, text: string, status: Status) {
  const hint = commandsConfig.types.application ? "/help" : `@${client.user.username} help`;
  const suffix = ` | ${hint}`;
  const statusText = text.slice(0, MAX_STATUS_LENGTH - suffix.length) + suffix;
  client.setStatus(status);
  try {
    if (client.user.statusText !== statusText) await client.api.updateMe({ statusText });
  } catch (e) {
    logger.warn(`Couldn't change the status: ${e}`);
  }
}

// set activity (a.k.a. the gamer code)
export async function activityChanger(client: BroClient) {
  if (broadcast || !client.ready) return;
  const message: StatusMessage = random(messagesConfig.messages as StatusMessage[]);
  const { name, status = "dnd" } = typeof message === "string" ? { name: message } : message;
  // There's no "Playing" in front of it, so it has to say that itself.
  await setStatus(client, `Playing ${name}`, (statuses.includes(status) ? status : "dnd") as Status);
}

export async function checkBroadcast(client: BroClient, db: DatabasePlugin | undefined) {
  const message = await db?.getBroadcast();
  if (message) await startBroadcast(client, message);
}

export async function startBroadcast(client: BroClient, message: string) {
  broadcast = true;
  await setStatus(client, message, "dnd");
}

export async function endBroadcast(client: BroClient) {
  broadcast = false;
  await activityChanger(client);
}
