import os from "node:os";
import process from "node:process";
import Command from "#cmd-classes/command.js";
import { getOwner } from "#utils/mentions.js";
import { detectRuntime, getEnv } from "#utils/runtime.js";
import packageJson from "../../package.json" with { type: "json" };

class StatsCommand extends Command {
  async run() {
    const uptime = process.uptime() * 1000;
    const connUptime = this.client.uptime;
    const owner = getOwner(this.client);
    const servers = this.client.cache.servers.size;
    const processMem = `${(process.memoryUsage().heapUsed / 1000 / 1000).toFixed(2)} MB`;
    const runtime = detectRuntime();
    return {
      embeds: [
        {
          author: {
            name: this.getString("commands.responses.stats.header"),
          },
          description: this.getString("managedBy", { params: { owner: owner?.displayName ?? "N/A" } }),
          color: 0xff0000,
          fields: [
            {
              name: this.getString("commands.responses.stats.version"),
              value: `v${packageJson.version}${getEnv("NODE_ENV") === "development" ? `-dev (${getEnv("GIT_REV")})` : ""}`,
            },
            {
              name: this.getString("commands.responses.stats.processUsage"),
              value: processMem,
              inline: true,
            },
            {
              name: this.getString("commands.responses.stats.botUptime"),
              value: this.getString("timeFormat", {
                params: {
                  days: Math.trunc(uptime / 86400000).toString(),
                  hours: (Math.trunc(uptime / 3600000) % 24).toString(),
                  minutes: (Math.trunc(uptime / 60000) % 60).toString(),
                  seconds: (Math.trunc(uptime / 1000) % 60).toString(),
                },
              }),
            },
            {
              name: this.getString("commands.responses.stats.connectionUptime"),
              value: this.getString("timeFormat", {
                params: {
                  days: Math.trunc(connUptime / 86400000).toString(),
                  hours: (Math.trunc(connUptime / 3600000) % 24).toString(),
                  minutes: (Math.trunc(connUptime / 60000) % 60).toString(),
                  seconds: (Math.trunc(connUptime / 1000) % 60).toString(),
                },
              }),
            },
            {
              name: this.getString("commands.responses.stats.host"),
              value: `${os.type()} ${os.release()} (${os.arch()})`,
              inline: true,
            },
            {
              name: this.getString("commands.responses.stats.library"),
              value: "axios, ws, werift",
              inline: true,
            },
            {
              name: this.getString(`commands.responses.stats.${runtime.type}Version`),
              value: runtime.version ?? "N/A",
              inline: true,
            },
            {
              name: this.getString("commands.responses.stats.servers"),
              value: servers.toString(),
              inline: true,
            },
          ],
        },
      ],
    };
  }

  static description = "Gets some statistics about me";
  static aliases = ["status", "stat"];
}

export default StatsCommand;
