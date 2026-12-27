import Command from "#cmd-classes/command.js";
import { paths } from "#utils/collections.js";
import { load, sendSuggestions } from "#utils/handler.js";
/** @import { CommandFlag } from "#utils/types.js" */

class ReloadCommand extends Command {
  async run() {
    if (!this.isOwner) return this.getString("commands.responses.reload.botOwnerOnly");
    const commandName = this.getOptionString("cmd") ?? this.text;
    if (!commandName || !commandName.trim()) return this.getString("commands.responses.reload.noInput");
    await this.acknowledge();
    const path = paths.get(commandName);
    if (!path) return this.getString("commands.responses.reload.noCommand");
    const result = await load(path);
    const skipSend = this.getOptionBoolean("skipsend");
    if (!skipSend) {
      await sendSuggestions(this.client);
    }
    if (result?.name !== commandName) return this.getString("commands.responses.reload.reloadFailed");
    return this.getString("commands.responses.reload.reloaded", {
      params: {
        command: commandName,
      },
    });
  }

  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "cmd",
      type: "string",
      description: "The command to reload",
      classic: true,
      required: true,
    },
    {
      name: "skipsend",
      type: "boolean",
      description: "Skips sending the list of commands to Bro app again",
      classic: true,
    },
  ];

  static description = "Reloads a command";
  static adminOnly = true;
}

export default ReloadCommand;
