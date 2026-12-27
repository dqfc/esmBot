import Command from "#cmd-classes/command.js";
import { aliases, commands } from "#utils/collections.js";
/** @import { CommandFlag } from "#utils/types.js" */

class CommandDisableCommand extends Command {
  async run() {
    this.success = false;
    if (!this.server) return this.getString("guildOnly");
    if (!this.database) return this.getString("noDatabase");
    if (!this.isAdmin && !this.isOwner) return this.getString("commands.responses.command.adminOnly");

    const commandName = this.getOptionString("cmd", true)?.toLowerCase();
    if (!commandName) return this.getString("commands.responses.command.noInput");
    if (!commands.has(commandName.split(" ")[0]) && !aliases.has(commandName))
      return this.getString("commands.responses.command.invalidCmd");

    const guildDB = await this.database.getGuild(this.server.id);
    const command = aliases.get(commandName) ?? commandName;

    if (command === "command") return this.getString("commands.responses.command.cannotDisable");
    if (guildDB.disabled_commands.includes(command))
      return this.getString("commands.responses.command.alreadyDisabled");

    await this.database.disableCommand(this.server.id, command);
    this.success = true;
    return this.getString("commands.responses.command.disabled", {
      params: {
        command,
        prefix: guildDB.prefix,
      },
    });
  }

  static description = "Disables a command";
  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "cmd",
      type: "string",
      description: "The command to disable",
      classic: true,
      required: true,
    },
  ];
  static directAllowed = false;
  static dbRequired = true;
}

export default CommandDisableCommand;
