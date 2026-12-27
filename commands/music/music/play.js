import MusicCommand from "#cmd-classes/musicCommand.js";
import { play } from "#utils/soundplayer.js";
/** @import { CommandFlag } from "#utils/types.js" */

class MusicPlayCommand extends MusicCommand {
  async run() {
    this.success = false;
    if (!this.server) return this.getString("guildOnly");
    let query = this.getOptionString("query", true)?.trim() ?? "";
    const attachment = this.getOptionAttachment();
    if (!query && !attachment) return this.getString("commands.responses.play.noInput");
    await this.acknowledge();
    if (query.startsWith("||") && query.endsWith("||")) query = query.slice(2, -2);
    if (query.startsWith("<") && query.endsWith(">")) query = query.slice(1, -1);
    const { success, content } = await play(this.client, query || this.client.fileUrl(attachment?.url ?? ""), {
      channel: this.channel,
      server: this.server,
      member: this.author,
      locale: this.locale,
      name: query ? undefined : attachment?.name,
    });
    this.success = success;
    return content;
  }

  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "query",
      type: "string",
      description: "An audio search query or URL",
      classic: true,
      required: true,
    },
  ];
  static description = "Plays a song or adds it to the queue";
  static aliases = ["play", "p"];
}

export default MusicPlayCommand;
