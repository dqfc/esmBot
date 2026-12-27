import Command from "#cmd-classes/command.js";
/** @import { CommandFlag } from "#utils/types.js" */

class EmoteCommand extends Command {
  async run() {
    let emoji = this.getOptionString("emoji") ?? this.text;
    const replied = await this.client.repliedTo(this.message);
    if (replied) emoji = `${emoji} ${replied.content}`;
    if (!emoji.trim()) return this.getString("commands.responses.emote.noInput");
    const urls = [];
    const custom = [...this.client.cache.emojis.values()];
    for (const [, name] of emoji.matchAll(/:([\w-]+):/g)) {
      // The server's own emoji come first, since other servers can have one with the same name.
      const match = this.server?.emojis.find((e) => e.name === name) ?? custom.find((e) => e.name === name);
      if (match) urls.push(this.client.fileUrl(match.url));
    }
    const emojiMatches = emoji.match(/\p{RGI_Emoji}/gv);
    if (emojiMatches) {
      for (const emoji of emojiMatches) {
        const fixed = emoji.includes("\u200d") ? emoji : emoji.replaceAll("\ufe0f", "");
        let codePoints = [...fixed].map((v) => v.codePointAt(0)?.toString(16)).join("-");
        // edge case, the twemoji js parser happens to miss this
        if (emoji == "👁️‍🗨️") codePoints = "1f441-200d-1f5e8";
        urls.push(`https://cdn.jsdelivr.net/gh/jdecked/twemoji@latest/assets/72x72/${codePoints}.png`);
      }
    }
    if (urls.length > 0) return urls.join(" ");
    this.success = false;
    return this.getString("commands.responses.emote.invalidEmoji");
  }

  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "emoji",
      type: "string",
      description: "The emoji you want to get",
      classic: true,
      required: true,
    },
  ];

  static description = "Gets a raw emote image";
  static aliases = ["e", "em", "hugemoji", "hugeemoji", "emoji"];
}

export default EmoteCommand;
