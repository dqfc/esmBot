import Command from "#cmd-classes/command.js";

class CatCommand extends Command {
  async run() {
    await this.acknowledge();
    try {
      const data = await fetch("https://files.esmbot.net/cta", {
        method: "HEAD",
        signal: AbortSignal.timeout(3000),
        redirect: "manual",
      });
      return `https://files.esmbot.net${data.headers.get("location")}`;
    } catch {
      this.success = false;
      return this.getString("commands.responses.cat.error");
    }
  }

  static description = "Gets a random cat picture";
  static aliases = ["kitters", "kitties", "kitty", "cattos", "catto", "cats", "cta"];
}

export default CatCommand;
