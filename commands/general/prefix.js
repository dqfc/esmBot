import Command from "#cmd-classes/command.js";
import { getEnv } from "#utils/runtime.js";
/** @import { CommandFlag } from "#utils/types.js" */

class PrefixCommand extends Command {
  async run() {
    if (!this.server)
      return this.getString("commands.responses.prefix.current", {
        params: {
          prefix: getEnv("PREFIX") ?? "&",
        },
      });
    const guild = await this.database?.getGuild(this.server.id);
    if (this.args.length !== 0) {
      if (!this.database) {
        return this.getString("commands.responses.prefix.stateless");
      }
      if (!this.isAdmin && !this.isOwner) {
        this.success = false;
        return this.getString("commands.responses.prefix.adminOnly");
      }
      await this.database.setPrefix(this.args[0], this.server.id);
      return this.getString("commands.responses.prefix.changed", {
        params: {
          prefix: this.args[0],
        },
      });
    }
    return this.getString("commands.responses.prefix.current", {
      params: {
        prefix: guild?.prefix ?? getEnv("PREFIX") ?? "&",
      },
    });
  }

  static description = "Checks/changes the server prefix";
  static aliases = ["setprefix", "changeprefix", "checkprefix"];
  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "prefix",
      type: "string",
      description: "The server prefix you want to use",
      classic: true,
    },
  ];
}

export default PrefixCommand;
