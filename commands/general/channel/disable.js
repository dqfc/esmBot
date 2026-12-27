import Command from "#cmd-classes/command.js";
/** @import { CommandFlag } from "#utils/types.js" */

class ChannelDisableCommand extends Command {
  async run() {
    this.success = false;
    if (!this.server) return this.getString("guildOnly");
    if (!this.database) return this.getString("noDatabase");
    if (!this.isAdmin && !this.isOwner) return this.getString("commands.responses.channel.adminOnly");

    const name = this.getOptionString("channel", true)?.replace(/^#/, "");
    const channel = name
      ? this.server.channels.find((c) => c.id === name || c.name.toLowerCase() === name.toLowerCase())
      : this.channel;
    if (!channel) return this.getString("commands.responses.channel.notInServer");
    const guildDB = await this.database.getGuild(this.server.id);
    if (guildDB.disabled.includes(channel.id)) return this.getString("commands.responses.channel.alreadyDisabled");

    await this.database.disableChannel(channel.id, this.server.id);
    this.success = true;
    return this.getString("commands.responses.channel.disabled", {
      params: {
        prefix: guildDB.prefix,
      },
    });
  }

  static description = "Disables commands in a channel";
  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "channel",
      type: "string",
      description: "The channel to disable",
      classic: true,
    },
  ];
  static directAllowed = false;
  static dbRequired = true;
}

export default ChannelDisableCommand;
