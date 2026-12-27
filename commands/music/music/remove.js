import MusicCommand from "#cmd-classes/musicCommand.js";
/** @import { CommandFlag } from "#utils/types.js" */

class MusicRemoveCommand extends MusicCommand {
  async run() {
    this.success = false;
    if (!this.server) return this.getString("guildOnly");
    if (!this.inVoice) return this.getString("sound.noVoiceState");
    if (!this.connection) return this.getString("sound.notInVoice");
    if (!this.isHost && !this.isOwner) return this.getString("commands.responses.remove.notHost");
    const pos = this.getOptionInteger("position");
    // The first one is playing right now. That's what the skip command is for.
    if (pos === undefined || pos < 2 || pos > this.queue.length)
      return this.getString("commands.responses.remove.invalidPosition");
    const [removed] = this.queue.splice(pos - 1, 1);
    this.success = true;
    return `🔊 ${this.getString("commands.responses.remove.removed", { params: { song: removed.title || this.getString("sound.blank") } })}`;
  }

  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "position",
      type: "integer",
      description: "The queue position you want to remove",
      minValue: 2,
      required: true,
      classic: true,
    },
  ];
  static description = "Removes a song from the queue";
  static aliases = ["remove", "rm"];
}

export default MusicRemoveCommand;
