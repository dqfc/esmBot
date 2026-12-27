import Command from "#cmd-classes/command.js";

class DogCommand extends Command {
  async run() {
    await this.acknowledge();
    try {
      const data = await fetch("https://files.esmbot.net/dog", {
        method: "HEAD",
        signal: AbortSignal.timeout(3000),
        redirect: "manual",
      });
      return `https://files.esmbot.net${data.headers.get("location")}`;
    } catch {
      this.success = false;
      return this.getString("commands.responses.dog.error");
    }
  }

  static description = "Gets a random dog picture";
  static aliases = ["doggos", "doggo", "pupper", "puppers", "dogs", "puppy", "puppies", "pups", "pup"];
}

export default DogCommand;
