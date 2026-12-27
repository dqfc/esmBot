import type { Track } from "#utils/audioSource.js";
import { players, queues, type SoundPlayer } from "#utils/soundplayer.js";
import type BroClient from "../bro/client.ts";
import type { DatabasePlugin } from "../database.ts";
import Command, { type CommandOptions } from "./command.ts";

class MusicCommand extends Command {
  connection?: SoundPlayer;
  queue: Track[];
  constructor(client: BroClient, database: DatabasePlugin | undefined, options: CommandOptions) {
    super(client, database, options);
    if (this.server) {
      this.connection = players.get(this.server.id);
      this.queue = queues.get(this.server.id) ?? [];
    } else {
      this.queue = [];
    }
  }

  /** Whether the author is in one of this server's calls. */
  get inVoice() {
    return !!this.server && !!this.client.cache.voiceChannelOf(this.author.id, this.server);
  }

  /** Whether the author started the music, or was given control of it. */
  get isHost() {
    return this.connection?.host === this.author.id;
  }

  static directAllowed = false;
}

export default MusicCommand;
