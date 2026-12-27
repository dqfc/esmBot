import Command from "#cmd-classes/command.js";
/** @import { CommandFlag } from "#utils/types.js" */

const blacklist = ["create", "add", "edit", "remove", "delete", "list", "random", "own", "owner"];

class TagsAddCommand extends Command {
  async run() {
    if (!this.database) return this.getString("noDatabase");
    if (!this.server) return this.getString("guildOnly");
    const { tag_roles } = await this.database.getGuild(this.server.id);
    // The server's own ID stands for everyone in it.
    if (!this.isAdmin && !this.isOwner && !tag_roles.includes(this.server.id))
      return this.getString("commands.responses.tags.noRolePerms");
    const tagName = this.getOptionString("name") ?? this.args[0];
    if (!tagName || !tagName.trim()) return this.getString("commands.responses.tags.addName");
    const content = this.textAfter(1);
    if (!content) return this.getString("commands.responses.tags.noContent");
    if (blacklist.includes(tagName)) return this.getString("commands.responses.tags.invalidName");
    const getResult = await this.database.getTag(this.server.id, tagName);
    if (getResult) return this.getString("commands.responses.tags.exists");
    await this.database.setTag(
      {
        name: tagName,
        content,
        author: this.author.id,
      },
      this.server.id,
    );
    this.success = true;
    return this.getString("commands.responses.tags.added", {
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

  static description = "Adds a tag";
  static directAllowed = false;
  static dbRequired = true;
  // The content can have anything in it, including things that look like options.
  static rawArgs = true;
}

export default TagsAddCommand;
