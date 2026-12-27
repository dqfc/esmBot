import MusicCommand from "#cmd-classes/musicCommand.js";

class MusicShuffleCommand extends MusicCommand {
  async run() {
    this.success = false;
    if (!this.server) return this.getString("guildOnly");
    if (!this.inVoice) return this.getString("sound.noVoiceState");
    if (!this.connection) return this.getString("sound.notInVoice");
    if (!this.isHost) return this.getString("commands.responses.shuffle.notHost");
    this.connection.shuffle = !this.connection.shuffle;
    this.success = true;
    return `🔊 ${this.getString(this.connection.shuffle ? "commands.responses.shuffle.nowShuffling" : "commands.responses.shuffle.notShuffling")}`;
  }

  static description = "Shuffles the music";
  static aliases = ["shuffle", "toggleshuffle"];
}

export default MusicShuffleCommand;
