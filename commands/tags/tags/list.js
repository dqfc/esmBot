import Command from "#cmd-classes/command.js";
import { PaginationMixin } from "#pagination";

class TagsListCommand extends PaginationMixin(Command) {
  async run() {
    if (!this.database) return this.getString("noDatabase");
    if (!this.server) return this.getString("guildOnly");
    const tagList = await this.database.getTags(this.server.id);
    const embeds = [];
    const groups = [];
    let arrIndex = 0;
    const keys = Object.keys(tagList);
    for (let i = 0; i < keys.length; i += 15) {
      groups[arrIndex] = keys.slice(i, i + 15);
      arrIndex++;
    }
    for (const [i, value] of groups.entries()) {
      embeds.push({
        embeds: [
          {
            title: this.getString("commands.responses.tags.list"),
            color: 0xff0000,
            footer: {
              text: this.getString("pagination.page", {
                params: {
                  page: (i + 1).toString(),
                  amount: groups.length.toString(),
                },
              }),
            },
            description: value?.join("\n"),
            author: {
              name: this.author.displayName,
            },
          },
        ],
      });
    }
    if (embeds.length === 0) return this.getString("commands.responses.tags.noTags");
    this.success = true;
    return this.paginator(embeds);
  }

  static description = "Lists every tag in this server";
  static directAllowed = false;
  static dbRequired = true;
}

export default TagsListCommand;
