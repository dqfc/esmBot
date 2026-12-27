import Command from "#cmd-classes/command.js";
/** @import { CommandFlag } from "#utils/types.js" */

class TagsDeleteCommand extends Command {
  async run() {
    if (!this.database) return this.getString("noDatabase");
    if (!this.server) return this.getString("guildOnly");
    const tagName = this.getOptionString("name") ?? this.args[0];
    if (!tagName) return this.getString("commands.responses.tags.deleteName");
    const getResult = await this.database.getTag(this.server.id, tagName);
    if (!getResult) return this.getString("commands.responses.tags.invalid");
    if (getResult.author !== this.author.id && !this.isAdmin && !this.isOwner)
      return this.getString("commands.responses.tags.notOwner");
    await this.database.removeTag(tagName, this.server.id);
    this.success = true;
    return this.getString("commands.responses.tags.deleted", {
      params: {
        name: tagName,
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

  static description = "Deletes a tag";
  static directAllowed = false;
  static dbRequired = true;
}

export default TagsDeleteCommand;
