import Command from "#cmd-classes/command.js";
/** @import { CommandFlag } from "#utils/types.js" */

class BannerCommand extends Command {
  async run() {
    const wanted = this.getOptionString("member", true);
    const user = wanted ? this.getOptionUser("member", true) : this.author;
    if (!user) {
      this.success = false;
      return this.getString("noUser");
    }
    if (user.bannerUrl) return this.client.fileUrl(user.bannerUrl);
    this.success = false;
    return this.getString(`commands.responses.banner.${user.id === this.author.id ? "noSelfBanner" : "noUserBanner"}`);
  }

  static description = "Gets a user's banner";
  static aliases = ["userbanner"];
  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "member",
      type: "user",
      description: "The member to get the banner from",
      classic: true,
    },
  ];
}

export default BannerCommand;
