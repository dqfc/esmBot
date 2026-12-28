import "./env.ts";
import process from "node:process";
import { detectRuntime, getEnv } from "#utils/runtime.js";

const runtimeInfo = detectRuntime();

if (runtimeInfo.type === "node" && runtimeInfo.version) {
  const [major, minor, patch] = runtimeInfo.version.split(".").map(Number);
  if (major < 22 || (major === 22 && minor < 22 && patch < 2) || (major === 24 && minor < 15)) {
    console.error(`You are currently running Node.js version ${runtimeInfo.version}.
esmBot requires Node.js version 22.22.2, 23.11.1, 24.15.0, or 26.0.0 and above.
Please refer to step 2 of the setup guide: https://docs.esmbot.net/setup/#2-install-nodejs`);
    process.exit(1);
  }
}
if (runtimeInfo.platform === "win32") {
  console.error(
    "\x1b[1m\x1b[31m\x1b[40m" +
      `WINDOWS IS NOT OFFICIALLY SUPPORTED!
Although there's a (very) slim chance of it working, multiple aspects of esmBot are built with UNIX-like systems in mind and could break on Win32-based systems. If you want to run esmBot on Windows, using Windows Subsystem for Linux is highly recommended.
esmBot will continue to run past this message in 5 seconds, but keep in mind that it could break at any time. Continue running at your own risk; alternatively, stop the bot using Ctrl+C and install WSL.` +
      "\x1b[0m",
  );
  await new Promise((resolve) => setTimeout(resolve, 5000));
}

const url = getEnv("BRO_URL");
const token = getEnv("BRO_TOKEN");
if (!url || !URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol)) {
  console.error(`No valid address was provided!
Put the address you open Bro app at in your .env file as BRO_URL, such as https://bro.example.com.`);
  process.exit(1);
}
if (!token) {
  console.error(`No token was provided!
In Bro app, open Settings, then Bots, and create a bot. Copy its token and put it in your .env file as BRO_TOKEN.`);
  process.exit(1);
}

import { glob, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import commandConfig from "#config/commands.json" with { type: "json" };
import { locales } from "#utils/collections.js";
import { load } from "#utils/handler.js";
import logger from "#utils/logger.js";
import { initMediaLib, reloadMediaConnections } from "#utils/media.js";
import { serveMetrics } from "#utils/metrics.js";
import { exit, getVers, initLog } from "#utils/misc.js";
import { reload } from "#utils/soundplayer.js";
import { parseThreshold } from "#utils/tempimages.js";
import BroClient from "./bro/client.ts";
import { init as dbInit } from "./database.ts";
import events from "./events/index.ts";

const runtime = detectRuntime();

await getVers();
initLog();

if (!commandConfig.types.classic && !commandConfig.types.application) {
  logger.error(
    "Both classic and slash commands are disabled! Please enable at least one command type in config/commands.json.",
  );
  process.exit(1);
}

const database = await dbInit();
if (database) {
  // database handling
  const dbResult = await database.upgrade();
  if (dbResult === 1) process.exit(1);
}

// process the threshold into bytes early
const tempdir = getEnv("TEMPDIR");
const threshold = getEnv("THRESHOLD");
if (tempdir && threshold) {
  await parseThreshold(tempdir, threshold);
}

// register locales
logger.log("info", "Attempting to load locale data...");
for await (const localeFile of glob(resolve(import.meta.dirname, "..", "locales", "*.json"))) {
  logger.log("main", `Loading locales from ${localeFile}...`);
  try {
    const commandArray = localeFile.split("/");
    const localeName = commandArray.at(-1)!.split(".")[0];
    const data = await readFile(localeFile, { encoding: "utf8" });
    locales.set(localeName, JSON.parse(data));
  } catch (e) {
    logger.error(`Failed to register locales from ${localeFile}: ${e}`);
  }
}
logger.log("info", "Finished loading locale data.");

// register commands and their info
logger.log("info", "Attempting to load commands...");
for await (const commandFile of glob(
  resolve(import.meta.dirname, "..", "commands", "*", runtime.tsLoad ? "*.{js,ts}" : "*.js"),
)) {
  try {
    await load(commandFile);
  } catch (e) {
    logger.error(`Failed to register command from ${commandFile}: ${e}`);
  }
}
logger.log("info", "Finished loading commands.");

if (database) {
  await database.setup();
}
if (getEnv("API_TYPE") === "ws") await reloadMediaConnections();
else await initMediaLib();

const missing = await reload();
if (missing.length) logger.warn(`Music won't work, because ${missing.join(" and ")} couldn't be found.`);

const client = new BroClient({ url, token });

// register events
logger.log("info", "Registering events...");
for (const [name, event] of Object.entries(events)) {
  logger.log("main", `Registering ${name} event...`);
  client.on(name as keyof typeof events, async (...args: unknown[]) => {
    try {
      await (event as Function)({ client, database }, ...args);
    } catch (e) {
      logger.error(`The ${name} event ran into an error: ${(e as Error).stack ?? e}`);
    }
  });
}
logger.log("info", "Registered events.");

const metricsPort = Number(getEnv("METRICS_PORT"));
if (metricsPort) serveMetrics(metricsPort, client, database);

process.on("SIGINT", async () => {
  logger.info("SIGINT detected, shutting down...");
  await exit(client, database);
});

process.on("SIGTERM", async () => {
  logger.info("SIGTERM detected, shutting down...");
  await exit(client, database);
});

client.connect();
