import { info } from "#utils/logger.js";
import type { EventParams } from "#utils/types.js";
import type { Server } from "../bro/types.ts";

// run when the bot is added to a server
export default (_: EventParams, server: Server) => {
  info(`[SERVER JOIN] ${server.name} (${server.id}) added the bot.`);
};
