import { writeDate } from "#bro/convert.js";
import Command from "#cmd-classes/command.js";
/** @import { CommandFlag } from "#utils/types.js" */

class SnowflakeCommand extends Command {
  async run() {
    this.success = false;
    const input = this.getOptionString("id") ?? this.args[0];
    if (!input) return this.getString("commands.responses.snowflake.noInput");
    const digits = input.match(/^<?[@#]?[&!]?(\d{1,20})>?$/)?.[1];
    if (!digits || BigInt(digits) < 21154535154122752n) return this.getString("commands.responses.snowflake.invalid");
    this.success = true;
    return writeDate(Number(BigInt(digits) / 4194304n + 1420070400000n));
  }

  static description = "Converts a Discord snowflake id into a timestamp";
  static aliases = ["timestamp", "snowstamp", "snow"];
  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "id",
      type: "string",
      description: "A snowflake ID",
      classic: true,
    },
  ];
}

export default SnowflakeCommand;
