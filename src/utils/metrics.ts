import { createServer } from "node:http";
import process from "node:process";
import type BroClient from "../bro/client.ts";
import type { DatabasePlugin } from "../database.ts";
import logger from "./logger.ts";

/** Serves numbers about the bot in a format Prometheus can read. */
export function serveMetrics(port: number, client: BroClient, database: DatabasePlugin | undefined) {
  const httpServer = createServer(async (req, res) => {
    if (req.method !== "GET") {
      res.statusCode = 405;
      return res.end("GET only");
    }
    const { pathname } = new URL(req.url ?? "/", "http://localhost");
    if (pathname !== "/" && pathname !== "/metrics") {
      res.statusCode = 404;
      return res.end("404 Not Found");
    }

    const lines = [
      "# HELP esmbot_command_count Number of times a command has been run",
      "# TYPE esmbot_command_count counter",
    ];
    try {
      const counts = await database?.getCounts(true);
      for (const [command, count] of counts ?? []) lines.push(`esmbot_command_count{command="${command}"} ${count}`);
    } catch (e) {
      logger.error(`Couldn't read the command counts: ${e}`);
      res.statusCode = 500;
      return res.end("500 Internal Server Error");
    }
    lines.push(
      "# HELP esmbot_servers Number of servers the bot is in",
      "# TYPE esmbot_servers gauge",
      `esmbot_servers ${client.cache.servers.size}`,
      "# HELP esmbot_connected Whether the bot is connected to Bro app",
      "# TYPE esmbot_connected gauge",
      `esmbot_connected ${client.ready ? 1 : 0}`,
    );
    if (client.gateway.latency !== undefined) {
      lines.push(
        "# HELP esmbot_gateway_ping Latency of the connection to Bro app in milliseconds",
        "# TYPE esmbot_gateway_ping gauge",
        `esmbot_gateway_ping ${client.gateway.latency}`,
      );
    }
    lines.push(
      "# HELP esmbot_total_mem Total memory usage of the bot",
      "# TYPE esmbot_total_mem gauge",
      `esmbot_total_mem ${process.memoryUsage().heapUsed}`,
    );
    res.setHeader("Content-Type", "text/plain; version=0.0.4; charset=utf-8");
    res.end(`${lines.join("\n")}\n`);
  });

  httpServer.on("error", (e) => logger.error(`The metrics server ran into an error: ${e}`));
  httpServer.listen(port, () => {
    logger.log("info", `Serving metrics on port ${port}`);
  });
  return httpServer;
}
