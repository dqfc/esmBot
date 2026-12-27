import MusicCommand from "#cmd-classes/musicCommand.js";
import { skip, skipVotes, votesNeeded } from "#utils/soundplayer.js";

class MusicSkipCommand extends MusicCommand {
  async run() {
    this.success = false;
    if (!this.server) return this.getString("guildOnly");
    if (!this.inVoice) return this.getString("sound.noVoiceState");
    if (!this.connection) return this.getString("sound.notInVoice");
    if (!this.queue.length) return this.getString("sound.notPlaying");
    if (!this.isHost && !this.isAdmin) {
      const votes = skipVotes.get(this.server.id) ?? { ids: new Set(), max: votesNeeded(this.client, this.connection) };
      if (votes.ids.has(this.author.id)) return this.getString("commands.responses.skip.alreadyVoted");
      votes.ids.add(this.author.id);
      if (votes.ids.size < votes.max) {
        skipVotes.set(this.server.id, votes);
        this.success = true;
        return `🔊 ${this.getString("commands.responses.skip.voted", {
          params: {
            count: votes.ids.size.toString(),
            max: votes.max.toString(),
          },
        })}`;
      }
    }
    this.success = true;
    void skip(this.client, this.connection);
    return `🔊 ${this.getString("commands.responses.skip.skipped")}`;
  }

  static description = "Skips the current song";
  static aliases = ["skip", "forceskip", "s"];
}

export default MusicSkipCommand;
