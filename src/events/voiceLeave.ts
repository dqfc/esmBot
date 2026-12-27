import { checkCall, players } from "#utils/soundplayer.js";
import type { EventParams } from "#utils/types.js";

// run when someone leaves a call
export default async ({ client }: EventParams, _userId: string, channelId: string) => {
  for (const connection of players.values()) {
    if (connection.voiceChannel.id === channelId) await checkCall(client, connection);
  }
};
