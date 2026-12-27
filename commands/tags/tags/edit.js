import Command from "#cmd-classes/command.js";
/** @import { CommandFlag } from "#utils/types.js" */

class TagsEditCommand extends Command {
  async run() {
    if (!this.database) return this.getString("noDatabase");
    if (!this.server) return this.getString("guildOnly");
    const tagName = this.getOptionString("name") ?? this.args[0];
    if (!tagName || !tagName.trim()) return this.getString("commands.responses.tags.editName");
    const content = this.textAfter(1);
    if (!content) return this.getString("commands.responses.tags.noContent");
    const getResult = await this.database.getTag(this.server.id, tagName);
    if (!getResult) return this.getString("commands.responses.tags.invalid");
    if (getResult.author !== this.author.id && !this.isAdmin && !this.isOwner)
      return this.getString("commands.responses.tags.notOwner");
    await this.database.editTag(
      {
        name: tagName,
        content,
        author: this.author.id,
      },
      this.server.id,
    );
    this.success = true;
    return this.getString("commands.responses.tags.edited", {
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
    {
      name: "content",
      type: "string",
      description: "The content of the tag",
      required: true,
      classic: true,
    },
  ];

  static description = "Edits an existing tag";
  static directAllowed = false;
  static dbRequired = true;
  // The content can have anything in it, including things that look like options.
  static rawArgs = true;
}

export default TagsEditCommand;
