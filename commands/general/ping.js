import Command from "#cmd-classes/command.js";

class PingCommand extends Command {
  async run() {
    const latency = this.client.gateway.latency;
    const lines = [];
    const started = performance.now();
    const pingMessage = await this.reply({ content: `🏓 ${this.getString("commands.responses.ping.ping")}` });
    lines.push(
      this.getString("commands.responses.ping.latency", {
        params: { latency: Math.round(performance.now() - started).toString() },
      }),
    );
    if (latency !== undefined) {
      lines.push(
        this.getString("commands.responses.ping.gatewayLatency", {
          params: { latency: Math.round(latency).toString() },
        }),
      );
    }
    await this.client.edit(pingMessage, {
      content: `🏓 ${this.getString("commands.responses.ping.pong")}\n\`\`\`\n${lines.join("\n")}\n\`\`\``,
    });
    return undefined;
  }

  static description = "Checks how fast Bro app answers";
  static aliases = ["pong"];
}

export default PingCommand;
