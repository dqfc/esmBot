import { warn } from "#utils/logger.js";
import type { EventParams } from "#utils/types.js";

// run when the connection to Bro app drops
export default (_: EventParams, delay: number) => {
  warn(`Lost the connection to Bro app, trying again in ${Math.round(delay / 1000)} second(s)...`);
};
