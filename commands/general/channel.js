import Command from "#cmd-classes/command.js";

class ChannelCommand extends Command {
  static description = "Enables/disables commands in a channel";
  static directAllowed = false;
  static dbRequired = true;
}

export default ChannelCommand;
