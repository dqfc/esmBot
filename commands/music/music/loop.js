import MusicCommand from "#cmd-classes/musicCommand.js";

class MusicLoopCommand extends MusicCommand {
  async run() {
    this.success = false;
    if (!this.server) return this.getString("guildOnly");
    if (!this.inVoice) return this.getString("sound.noVoiceState");
    if (!this.connection) return this.getString("sound.notInVoice");
    if (!this.isHost && !this.isAdmin) return this.getString("commands.responses.loop.notHost");
    this.connection.loop = !this.connection.loop;
    this.success = true;
    return `🔊 ${this.getString(this.connection.loop ? "commands.responses.loop.nowLooping" : "commands.responses.loop.notLooping")}`;
  }

  static description = "Loops the music";
  static aliases = ["loop", "toggleloop", "repeat"];
}

export default MusicLoopCommand;
