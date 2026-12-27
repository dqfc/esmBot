import Command from "#cmd-classes/command.js";

class TagsRoleListCommand extends Command {
  async run() {
    this.success = false;
    if (!this.database) return this.getString("noDatabase");
    if (!this.server) return this.getString("guildOnly");
    const { tag_roles } = await this.database.getGuild(this.server.id);
    this.success = true;
    return this.getString(
      `commands.responses.tags.${tag_roles.includes(this.server.id) ? "rolesEveryone" : "rolesAdmins"}`,
    );
  }

  static description = "Shows who can add tags";
  static directAllowed = false;
  static dbRequired = true;
}

export default TagsRoleListCommand;
