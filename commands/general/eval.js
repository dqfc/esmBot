import { Buffer } from "node:buffer";
import Command from "#cmd-classes/command.js";
import { clean } from "#utils/sanitize.js";
/** @import { CommandFlag } from "#utils/types.js" */

const MAX_CONTENT = 4000;

class EvalCommand extends Command {
  async run() {
    if (!this.isOwner) {
      this.success = false;
      return this.getString("commands.responses.eval.botOwnerOnly");
    }
    await this.acknowledge();
    const code = this.text;
    try {
      // oxlint-disable-next-line no-eval
      let evaled = eval(code);
      if (evaled instanceof Promise) evaled = await evaled;
      const cleaned = clean(evaled);
      const sendString = `\`\`\`js\n${cleaned}\n\`\`\``;
      if (sendString.length > MAX_CONTENT) {
        return {
          content: this.getString("tooLarge"),
          files: [
            {
              contents: Buffer.from(cleaned),
              name: "result.txt",
            },
          ],
        };
      }
      return sendString;
    } catch (err) {
      return `\`${this.getString("errorCaps")}\` \`\`\`xl\n${clean(err)}\n\`\`\``;
    }
  }

  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "code",
      type: "string",
      description: "The code to execute",
      classic: true,
      required: true,
    },
  ];

  static description = "Executes JavaScript code";
  static aliases = ["run"];
  static adminOnly = true;
  static rawArgs = true;
}

export default EvalCommand;
