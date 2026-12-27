import MusicCommand from "#cmd-classes/musicCommand.js";
/** @import { CommandFlag } from "#utils/types.js" */

class MusicVolumeCommand extends MusicCommand {
  async run() {
    this.success = false;
    if (!this.server) return this.getString("guildOnly");
    if (!this.inVoice) return this.getString("sound.noVoiceState");
    if (!this.connection) return this.getString("sound.notInVoice");
    if (!this.isHost && !this.isAdmin) return this.getString("commands.responses.volume.notHost");
    const vol = this.getOptionInteger("level");
    if (vol === undefined) return this.getString("commands.responses.volume.noInput");
    this.connection.player.setVolume(vol);
    this.success = true;
    return `🔊 ${this.getString("commands.responses.volume.changed", { params: { volume: vol.toString() } })}`;
  }

  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "level",
      type: "integer",
      description: "The volume level",
      minValue: 0,
      maxValue: 100,
      required: true,
      classic: true,
    },
  ];
  static description = "Sets the volume of the music";
  static aliases = ["volume", "vol", "level"];
}

export default MusicVolumeCommand;
