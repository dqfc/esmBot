import Command from "#cmd-classes/command.js";

class CommandCommand extends Command {
  static description = "Enables/disables a command for a server";
  static aliases = ["cmd"];
  static directAllowed = false;
  static dbRequired = true;
}

export default CommandCommand;
