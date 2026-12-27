import Command from "#cmd-classes/command.js";
import { getOpenList } from "#pagination";
/** @import { CommandFlag } from "#utils/types.js" */

class PageCommand extends Command {
  async run() {
    this.success = false;
    const number = this.getOptionInteger("number");
    if (number === undefined) return this.getString("commands.responses.page.noInput");
    const jump = getOpenList(this.channel.id, this.author.id);
    if (!jump) return this.getString("commands.responses.page.noList");
    if (!(await jump(number))) return this.getString("commands.responses.page.invalid");
    this.success = true;
    return undefined;
  }

  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "number",
      type: "integer",
      description: "The page to go to",
      minValue: 1,
      classic: true,
      required: true,
    },
  ];

  static description = "Jumps to a page in the last list you opened";
  static aliases = ["jump"];
}

export default PageCommand;
