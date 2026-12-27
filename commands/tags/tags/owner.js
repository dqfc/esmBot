import Command from "#cmd-classes/command.js";
/** @import { CommandFlag } from "#utils/types.js" */

class TagsOwnerCommand extends Command {
  async run() {
    if (!this.database) return this.getString("noDatabase");
    if (!this.server) return this.getString("guildOnly");
    const tagName = this.getOptionString("name") ?? this.args[0];
    if (!tagName) return this.getString("commands.responses.tags.ownerName");
    const getResult = await this.database.getTag(this.server.id, tagName);
    if (!getResult) return this.getString("commands.responses.tags.invalid");
    const user = this.client.cache.users.get(getResult.author);
    this.success = true;
    if (!user) return this.getString("commands.responses.tags.ownedById", { params: { id: getResult.author } });
    return this.getString("commands.responses.tags.ownedBy", {
      params: {
        user: user.displayName,
        id: `@${user.username}`,
      },
    });
  }

  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "name",
      type: "string",
      description: "The name of the tag",
      required: true,
      classic: true,
    },
  ];

  static description = "Gets the owner of a tag";
  static directAllowed = false;
  static dbRequired = true;
}

export default TagsOwnerCommand;
