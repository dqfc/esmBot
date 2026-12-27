import { error } from "#utils/logger.js";

// run when Bro app doesn't accept the bot's token
export default () => {
  error(`Bro app didn't accept the bot's token, so the bot has stopped connecting.
Check BRO_TOKEN in your .env file, then start the bot again. You can make a new token in Bro app under Settings > Bots.`);
  // Exiting would make Docker or PM2 start it again and again with the same token.
  setInterval(() => {}, 2 ** 31 - 1);
};
