import Command from "#cmd-classes/command.js";
import { reload } from "#utils/soundplayer.js";

class SoundReloadCommand extends Command {
  async run() {
    if (!this.isOwner) {
      this.success = false;
      return this.getString("commands.responses.soundreload.botOwnerOnly");
    }
    await this.acknowledge();
    const missing = await reload();
    if (!missing.length) return this.getString("commands.responses.soundreload.ready");
    this.success = false;
    return this.getString("commands.responses.soundreload.missing", { params: { programs: missing.join(", ") } });
  }

  static description = "Checks if everything needed for music is installed";
  static aliases = ["soundcheck"];
  static adminOnly = true;
}

export default SoundReloadCommand;
