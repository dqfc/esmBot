import Command from "#cmd-classes/command.js";
/** @import { CommandFlag } from "#utils/types.js" */

class TagsRoleRemoveCommand extends Command {
  async run() {
    this.success = false;
    if (!this.database) return this.getString("noDatabase");
    if (!this.server) return this.getString("guildOnly");
    if (!this.isAdmin && !this.isOwner) return this.getString("commands.responses.tags.notOwnerRole");

    // Bro app has no roles of its own to pick from, and owners and admins can always add tags.
    const role = this.getOptionString("role", true)?.replace(/^@/, "").toLowerCase();
    if (!role || !["everyone", "member", "members"].includes(role))
      return this.getString("commands.responses.tags.noRole");
    const { id } = this.server;
    const { tag_roles } = await this.database.getGuild(id);
    if (!tag_roles.includes(id)) return this.getString("commands.responses.tags.missingRole");
    await this.database.removeTagRole(id, id);
    this.success = true;
    return this.getString("commands.responses.tags.roleRemoved", { params: { name: "everyone" } });
  }

  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "role",
      type: "role",
      description: "Has to be everyone, since admins can always add tags",
      required: true,
      classic: true,
    },
  ];

  static description = "Remove a role from the allowlist";
  static aliases = ["tags role delete"];
  static directAllowed = false;
  static dbRequired = true;
}

export default TagsRoleRemoveCommand;
