import { info } from "#utils/logger.js";
import { leaveChannel, players } from "#utils/soundplayer.js";
import type { EventParams } from "#utils/types.js";
import type { Server } from "../bro/types.ts";

// run when the bot is removed from a server
export default async ({ client }: EventParams, server: Server) => {
  info(`[SERVER LEAVE] ${server.name} (${server.id}) removed the bot.`);
  const connection = players.get(server.id);
  if (connection) await leaveChannel(client, connection);
};
