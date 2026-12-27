import MusicCommand from "#cmd-classes/musicCommand.js";
/** @import { CommandFlag } from "#utils/types.js" */

class MusicHostCommand extends MusicCommand {
  async run() {
    this.success = false;
    if (!this.server) return this.getString("guildOnly");
    if (!this.inVoice) return this.getString("sound.noVoiceState");
    if (!this.connection) return this.getString("sound.notInVoice");
    if (this.getOptionString("user", true)) {
      if (!this.isHost && !this.isOwner) return this.getString("commands.responses.host.notHost");
      const user = this.getOptionUser("user", true);
      if (!user) return this.getString("commands.responses.host.noUser");
      if (user.isBot) return "https://www.youtube.com/watch?v=rmQFcVR6vEs";
      if (!this.server.members.some((m) => m.userId === user.id))
        return this.getString("commands.responses.host.notMember");
      this.connection.host = user.id;
      this.success = true;
      return `🔊 ${this.getString("sound.newHost", { params: { member: `@${user.username}` } })}`;
    }
    const host = this.client.cache.users.get(this.connection.host);
    if (!host) return this.getString("commands.responses.host.noUser");
    this.success = true;
    return `🔊 ${this.getString("commands.responses.host.currentHost", { params: { member: host.displayName } })}`;
  }

  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "user",
      type: "user",
      description: "The user you want the new host to be",
      classic: true,
    },
  ];
  static description = "Gets or changes the host of the current voice session";
  static aliases = ["host", "sethost"];
}

export default MusicHostCommand;
