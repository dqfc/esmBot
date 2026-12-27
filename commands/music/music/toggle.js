import MusicCommand from "#cmd-classes/musicCommand.js";

class MusicToggleCommand extends MusicCommand {
  async run() {
    this.success = false;
    if (!this.server) return this.getString("guildOnly");
    if (!this.inVoice) return this.getString("sound.noVoiceState");
    if (!this.connection) return this.getString("sound.notInVoice");
    if (!this.isHost && !this.isAdmin) return this.getString("commands.responses.toggle.notHost");
    const player = this.connection.player;
    player.setPaused(!player.paused);
    this.success = true;
    return `🔊 ${this.getString(player.paused ? "commands.responses.toggle.paused" : "commands.responses.toggle.resumed")}`;
  }

  static description = "Pauses/resumes the current song";
  static aliases = ["toggle", "pause", "resume"];
}

export default MusicToggleCommand;
