import MusicCommand from "#cmd-classes/musicCommand.js";
import { leaveChannel } from "#utils/soundplayer.js";

class MusicStopCommand extends MusicCommand {
  async run() {
    this.success = false;
    if (!this.server) return this.getString("guildOnly");
    if (!this.inVoice) return this.getString("sound.noVoiceState");
    if (!this.connection) return this.getString("sound.notInVoice");
    if (!this.isHost && !this.isAdmin) return this.getString("commands.responses.stop.notHost");
    await leaveChannel(this.client, this.connection);
    this.success = true;
    return `🔊 ${this.getString("sound.endedInChannel", {
      params: {
        channel: this.connection.voiceChannel.name,
      },
    })}`;
  }

  static description = "Stops the music";
  static aliases = ["stop", "disconnect"];
}

export default MusicStopCommand;
