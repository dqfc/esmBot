import Command from "#cmd-classes/command.js";
import { getOwner } from "#utils/mentions.js";
import { getEnv } from "#utils/runtime.js";
import packageJson from "../../package.json" with { type: "json" };

class InfoCommand extends Command {
  async run() {
    const owner = getOwner(this.client);
    const servers = this.client.cache.servers.size;
    return {
      embeds: [
        {
          color: 0xff0000,
          author: {
            name: "esmBot Info/Credits",
          },
          description: this.getString("managedBy", { params: { owner: owner?.displayName ?? "N/A" } }),
          fields: [
            {
              name: `ℹ️ ${this.getString("commands.responses.info.version")}`,
              value: `v${packageJson.version}${getEnv("NODE_ENV") === "development" ? `-dev (${getEnv("GIT_REV")})` : ""}`,
            },
            {
              name: `📝 ${this.getString("commands.responses.info.creditsHeader")}`,
              value: this.getString("commands.responses.info.credits"),
            },
            {
              name: `💬 ${this.getString("commands.responses.info.totalServers")}`,
              value: servers.toString(),
            },
            {
              name: `💻 ${this.getString("commands.responses.info.sourceCode")}`,
              value: `[${this.getString("commands.responses.info.clickHere")}](https://github.com/dqfc/esmBot)`,
            },
            {
              name: `🌐 ${this.getString("commands.responses.info.translate")}`,
              value: `[${this.getString("commands.responses.info.clickHere")}](https://translate.codeberg.org/projects/esmbot/esmbot/)`,
            },
            {
              name: `🛡️ ${this.getString("commands.responses.info.privacyPolicy")}`,
              value: `[${this.getString("commands.responses.info.clickHere")}](https://esmbot.net/privacy.html)`,
            },
            {
              name: "🐘 Mastodon:",
              value: `[${this.getString("commands.responses.info.clickHere")}](https://wetdry.world/@esmBot)`,
              inline: true,
            },
            {
              name: "🦋 Bluesky:",
              value: `[${this.getString("commands.responses.info.clickHere")}](https://bsky.app/profile/esmbot.net)`,
              inline: true,
            },
          ],
        },
      ],
    };
  }

  static description = "Gets some info and credits about me";
  static aliases = ["botinfo", "credits"];
}

export default InfoCommand;
