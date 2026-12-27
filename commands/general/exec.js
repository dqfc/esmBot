import { Buffer } from "node:buffer";
import { exec as baseExec } from "node:child_process";
import { promisify } from "node:util";
import Command from "#cmd-classes/command.js";
import { clean } from "#utils/sanitize.js";
/** @import { CommandFlag } from "#utils/types.js" */
const exec = promisify(baseExec);

const MAX_CONTENT = 4000;

class ExecCommand extends Command {
  async run() {
    if (!this.isOwner) {
      this.success = false;
      return this.getString("commands.responses.exec.botOwnerOnly");
    }
    await this.acknowledge();
    const code = this.text;
    try {
      const execed = await exec(code);
      if (execed.stderr) return `\`${this.getString("errorCaps")}\` \`\`\`xl\n${clean(execed.stderr)}\n\`\`\``;
      const cleaned = clean(execed.stdout);
      const sendString = `\`\`\`bash\n${cleaned}\n\`\`\``;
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
      name: "cmd",
      type: "string",
      description: "The command to execute",
      classic: true,
      required: true,
    },
  ];

  static description = "Executes a shell command";
  static aliases = ["runcmd"];
  static adminOnly = true;
  static rawArgs = true;
}

export default ExecCommand;
