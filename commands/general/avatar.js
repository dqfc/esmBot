import Command from "#cmd-classes/command.js";
/** @import { CommandFlag } from "#utils/types.js" */

class AvatarCommand extends Command {
  async run() {
    const wanted = this.getOptionString("member", true);
    const user = wanted ? this.getOptionUser("member", true) : this.author;
    if (!user) {
      this.success = false;
      return this.getString("noUser");
    }
    if (user.avatarUrl) return this.client.fileUrl(user.avatarUrl);
    this.success = false;
    return this.getString(`commands.responses.avatar.${user.id === this.author.id ? "noSelfAvatar" : "noUserAvatar"}`);
  }

  static description = "Gets a user's avatar";
  static aliases = ["pfp", "ava"];
  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "member",
      type: "user",
      description: "The member to get the avatar from",
      classic: true,
    },
  ];
}

export default AvatarCommand;
