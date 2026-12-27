import { randomInt } from "node:crypto";
import messages from "#config/messages.json" with { type: "json" };
import { pendingCommands, runningCommands, selectedImages } from "#utils/collections.js";
import logger from "#utils/logger.js";
import { runMediaJob } from "#utils/media.js";
import mediaDetect from "#utils/mediadetect.js";
import { random } from "#utils/misc.js";
import { getEnv } from "#utils/runtime.js";
import { clean, cleanFilename, isEmpty } from "#utils/sanitize.js";
import { upload } from "#utils/tempimages.js";
import type { CommandFlag, JobOutput, MediaMeta, MediaParams } from "#utils/types.js";
import { MAX_UPLOAD_BYTES } from "../bro/api.ts";
import type { Attachment, Message, OutgoingFile, OutgoingMessage, User } from "../bro/types.ts";
import Command from "./command.ts";

// Quick jobs are done before this, and don't need a message saying they're busy.
const STATUS_DELAY_MS = 2500;

class MediaCommand extends Command {
  params?: object;

  paramsFunc(): object {
    return {};
  }

  async criteria(_text?: string | number | boolean | User | Attachment) {
    return true;
  }

  async run(): Promise<string | OutgoingMessage | undefined> {
    this.success = false;

    // check if this command has already been run in this channel with the same arguments, and we are awaiting its result
    // if so, don't re-run it
    if (runningCommands.has(this.author.id)) return this.getString("image.slowDown");

    await this.acknowledge();

    // before awaiting the command result, add this command to the set of running commands
    runningCommands.set(this.author.id, new Date());
    pendingCommands.delete(this.author.id);

    try {
      return await this.process();
    } catch (e) {
      const errString = String(e);
      if (errString.includes("media_not_working")) return this.getString("image.notWorking");
      if (errString.includes("Request ended prematurely due to a closed connection"))
        return this.getString("image.tryAgain");
      if (errString.includes("image_pixel_limit")) return this.getString("image.pixelLimit");
      if (errString.includes("media_job_killed")) return this.getString("image.tooLong");
      if (errString.includes("No available servers")) return this.getString("image.noServers");
      throw e;
    } finally {
      runningCommands.delete(this.author.id);
    }
  }

  /** Asks for an image, and remembers the command so it can go on once there is one. */
  private noImage(canUseSelection: boolean) {
    const staticProps = this.constructor as typeof MediaCommand;
    if (canUseSelection) {
      pendingCommands.set(this.author.id, new staticProps(this.client, this.database, this.origOptions));
    }
    const text =
      this.getString(`commands.noImage.${this.cmdName}`, { returnNull: true }) ||
      this.getString("image.noImage", { returnNull: true }) ||
      staticProps.noImage;
    return `${text} ${this.getString("image.tip", { params: { command: `${this.prefix}selectimage` } })}`;
  }

  private async process(): Promise<string | OutgoingMessage | undefined> {
    const staticProps = this.constructor as typeof MediaCommand;
    const link = this.getOptionString("link");
    const canUseSelection = !this.getOptionAttachment() && !link;

    let inputs: MediaMeta[] = [];
    if (staticProps.requiresMedia) {
      const selection = canUseSelection ? selectedImages.get(this.author.id) : undefined;
      if (selection) {
        inputs = [selection];
      } else {
        try {
          inputs = await mediaDetect(this.client, this.message, link);
        } catch (e) {
          if ((e as Error).name === "AbortError" || (e as Error).name === "TimeoutError")
            return this.getString("image.timeout");
          throw e;
        }
      }
      if (inputs.length === 0) return this.noImage(canUseSelection);
      selectedImages.delete(this.author.id);

      // The link was only there to pick the image, so it shouldn't end up in the text on it.
      const { fromText } = inputs[0];
      if (fromText) {
        this.text = this.text.replace(fromText, "").trim();
        this.args = this.args.filter((a) => a !== fromText);
      }
    }

    if (staticProps.requiresParam) {
      const text = this.getOption(staticProps.requiredParam, staticProps.requiredParamType, true) ?? this.text;
      if (
        text === undefined ||
        text === "" ||
        (typeof text === "string" && isEmpty(text)) ||
        !(await this.criteria(text))
      ) {
        return (
          this.getString(`commands.noParam.${this.cmdName}`, { returnNull: true }) ||
          this.getString("image.noParam", { returnNull: true }) ||
          staticProps.noParam
        );
      }
    }

    const mediaParams: MediaParams = {
      cmd: staticProps.command,
      params: {
        togif: !!this.getOptionBoolean("togif"),
        ...(this.params ?? this.paramsFunc()),
      },
      // Message IDs aren't unique enough, since a command can run again for the same one.
      id: randomInt(1, 2 ** 48 - 1).toString(),
      inputs: inputs.map(({ path }) => ({ path })),
    };

    let status: Promise<Message | undefined> | undefined;
    const statusTimer = setTimeout(() => {
      status = this.processMessage().catch((e) => {
        logger.warn(`Failed to send status message: ${e}`);
        return undefined;
      });
    }, STATUS_DELAY_MS);

    let result: JobOutput;
    try {
      result = await runMediaJob(mediaParams);
    } finally {
      clearTimeout(statusTimer);
      void status?.then((message) => {
        if (message) this.client.delete(message).catch((e) => logger.warn(`Failed to delete status message: ${e}`));
      });
    }

    const { buffer, type } = result;
    if (type === "large") return this.getString("image.large");
    if (type === "frames") return this.getString("image.frames");
    if (type === "small") return this.getString("image.small");
    if (type === "avis") return this.getString("image.animatedAVIF");
    if (type === "unknown") return this.getString("image.unknown");
    if (type === "noresult") return this.getString("image.noResult");
    if (type === "ratelimit") return this.getString("image.ratelimit");
    if (type === "nocmd") return this.getString("image.nocmd");
    if (type === "noanim") return this.getString("image.noanim");
    if (type === "nomedia") return this.noImage(canUseSelection);
    if (type === "empty") return staticProps.empty;

    this.success = true;
    if (type === "text") return `\`\`\`\n${clean(buffer.toString("utf8"), [], true)}\n\`\`\``;

    // Bro app has no alt text of its own, so it goes in the message.
    const alt = this.getOptionString("alt")?.trim();
    const content = alt && !isEmpty(alt) ? alt : "";
    const filename = this.getOptionString("filename");
    const file: OutgoingFile = {
      contents: buffer,
      name: `${(filename && cleanFilename(filename)) || staticProps.command}.${type}`,
    };
    if (buffer.length <= MAX_UPLOAD_BYTES) return { content, files: [file] };

    const tempdir = getEnv("TEMPDIR");
    if (!tempdir) {
      this.success = false;
      return this.getString("image.noTempServer");
    }
    const url = await upload(file, tempdir);
    return [content, url, `*${this.getString("image.tempSite")}*`].filter((v) => !!v).join("\n");
  }

  processMessage(): Promise<Message> {
    return this.client.send(this.message.channelId, {
      content: `${random(messages.emotes) || "⚙️"} ${this.getString("image.processing")}`,
    });
  }

  static addTextParam(maxLen?: number) {
    this.flags.unshift({
      name: "text",
      type: "string",
      description: "The text to put on the image",
      maxLength: maxLen ?? 4096,
      required: !this.textOptional,
      classic: true,
    });
  }

  static init() {
    this.flags = [];
    if (this.requiresMedia) {
      this.flags.push(
        {
          name: "image",
          type: "attachment",
          description: "An image/GIF attachment",
        },
        {
          name: "link",
          type: "string",
          description: "An image/GIF URL",
        },
      );
    }
    if (!this.alwaysGIF) {
      this.flags.push({
        name: "togif",
        type: "boolean",
        description: "Force GIF output",
      });
    }

    this.flags.push(
      {
        name: "ephemeral",
        type: "boolean",
        description: "Send the result to you in a direct message",
      },
      {
        name: "filename",
        maxLength: 240,
        type: "string",
        description: "Custom filename of the resulting media",
      },
      {
        name: "alt",
        maxLength: 1024,
        type: "string",
        description: "A description to post with the result",
      },
    );
    return this;
  }

  static allowedFonts = [
    "futura",
    "impact",
    "helvetica",
    "arial",
    "roboto",
    "noto",
    "times",
    "comic sans ms",
    "ubuntu",
  ];

  static requiresMedia = true;
  static requiresParam = false;
  static requiredParam = "text";
  static requiredParamType: CommandFlag["type"] = "string";
  static textOptional = false;
  static alwaysGIF = false;
  static noImage = "You need to provide an image/GIF!";
  static noParam = "You need to provide some text!";
  static empty = "The resulting output was empty!";
  static command = "";
}

export default MediaCommand;
