import MusicCommand from "#cmd-classes/musicCommand.js";
/** @import { CommandFlag } from "#utils/types.js" */

class MusicSeekCommand extends MusicCommand {
  async run() {
    this.success = false;
    if (!this.server) return this.getString("guildOnly");
    if (!this.inVoice) return this.getString("sound.noVoiceState");
    if (!this.connection) return this.getString("sound.notInVoice");
    if (!this.isHost) return this.getString("commands.responses.seek.notHost");
    const track = this.queue[0];
    if (!track || !this.connection.player.playing) return this.getString("sound.notPlaying");
    if (track.live || !track.length) return this.getString("commands.responses.seek.notSeekable");
    const pos = this.getOptionString("position", true) ?? "";
    let seconds;
    if (pos.includes(":")) {
      seconds = +pos.split(":").reduce((acc, time) => (60 * Number(acc) + +Number(time)).toString());
    } else {
      seconds = Number.parseFloat(pos);
    }
    if (Number.isNaN(seconds) || seconds * 1000 > track.length || seconds * 1000 < 0)
      return this.getString("commands.responses.seek.invalidPosition");
    this.connection.player.seek(seconds * 1000);
    this.success = true;
    return `🔊 ${this.getString("commands.responses.seek.seeked", { params: { seconds: seconds.toString() } })}`;
  }

  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "position",
      type: "string",
      description: "Seek to this position",
      required: true,
      classic: true,
    },
  ];
  static description = "Seeks to a different position in the music";
  static aliases = ["seek", "pos"];
}

export default MusicSeekCommand;
