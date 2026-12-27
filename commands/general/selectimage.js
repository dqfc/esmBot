import Command from "#cmd-classes/command.js";
import { ReactionCollector } from "#pagination";
import { pendingCommands, selectedImages } from "#utils/collections.js";
import { invokeCommand } from "#utils/invoke.js";
import logger from "#utils/logger.js";
import { request } from "#utils/media.js";
import mediaDetect from "#utils/mediadetect.js";
/** @import { CommandFlag } from "#utils/types.js" */

const RERUN = "🔁";

class SelectImageCommand extends Command {
  /** @type {Command | undefined} */
  pending;

  async run() {
    await this.acknowledge();
    this.success = false;
    const link = this.getOptionString("link", true);
    const mediaArr = await mediaDetect(this.client, this.message, link).catch((e) => {
      if (e.name === "AbortError" || e.name === "TimeoutError") return this.getString("image.timeout");
      throw e;
    });
    if (typeof mediaArr === "string") return mediaArr;

    let final;
    for (const media of mediaArr) {
      const type = await request(new URL(media.path), ["image"], true).catch(() => {});
      if (type) {
        final = media;
        break;
      }
    }
    if (!final) return this.getString("image.couldNotFind");

    selectedImages.set(this.author.id, { path: final.path });
    this.success = true;
    this.pending = pendingCommands.get(this.author.id);
    const selected = this.getString("image.selected");
    if (!this.pending) return { content: selected };
    const rerun = this.getString("image.rerun", { params: { command: this.pending.cmdName, emoji: RERUN } });
    return { content: `${selected}\n${rerun}` };
  }

  /**
   * @param {import("#bro/types.js").Message} [res]
   */
  async finalize(res) {
    const { pending } = this;
    if (!res || !pending) return;
    const collector = new ReactionCollector(this.client, res);
    collector.on("press", (emoji, userId) => {
      if (emoji !== RERUN || userId !== this.author.id) return;
      collector.stop();
      pendingCommands.delete(this.author.id);
      void invokeCommand(pending);
    });
    await this.client.react(res, RERUN).catch((e) => logger.warn(`Failed to add the re-run reaction: ${e}`));
  }

  /** @type {CommandFlag[]} */
  static flags = [
    {
      name: "link",
      type: "string",
      description: "An image/GIF URL",
      classic: true,
    },
  ];

  static description = "Picks an image for your next command (use it as a reply, or with a link or upload)";
  static aliases = ["select", "pick"];
  static ephemeral = true;
}

export default SelectImageCommand;
