import { inspect } from "node:util";
import type BroClient from "../bro/client.ts";
import type { Message } from "../bro/types.ts";
import { servers } from "./media.ts";
import { getEnv } from "./runtime.ts";

const optionalReplace = (token: string) => {
  return token === undefined || token === "" ? "" : token === "true" || token === "false" ? token : "<redacted>";
};

const sensitiveVars = ["BRO_TOKEN", "DB", "KLIPY", "OUTPUT", "TEMPDIR"];

// clean(text) to clean message of any private info or mentions
export function clean(input: unknown, remove: string[] = [], skipEnv = false) {
  let text = typeof input === "string" ? input : inspect(input, { depth: 1 });

  for (const entry of remove) {
    text = text.replaceAll(entry, optionalReplace(entry));
  }

  text = text.replaceAll("`", `\`${String.fromCharCode(8203)}`).replaceAll("@", `@${String.fromCharCode(8203)}`);

  if (!skipEnv) {
    for (const { server, auth } of servers) {
      text = text.replaceAll(server, optionalReplace(server));
      if (auth) text = text.replaceAll(auth, optionalReplace(auth));
    }

    for (const env of sensitiveVars) {
      const envValue = getEnv(env);
      if (envValue && envValue.length > 0) {
        text = text.replaceAll(envValue, optionalReplace(envValue));
      }
    }
  }

  return text;
}

// textEncode(string) to encode characters for image processing
export function textEncode(string: string) {
  return string
    .replaceAll("&", "&amp;")
    .replaceAll(">", "&gt;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;")
    .replaceAll("\\n", "\n")
    .replaceAll("\\:", ":")
    .replaceAll("\\,", ",");
}

/** Prepares text for an image. Mentions turn into the names people see. */
export function cleanMessage(client: BroClient, message: Message, content: string) {
  let cleanContent = content;
  for (const id of message.mentions) {
    const user = client.cache.users.get(id);
    if (!user) continue;
    cleanContent = cleanContent.replace(new RegExp(`@${user.username}\\b`, "gi"), () => `@${user.displayName}`);
  }
  return textEncode(cleanContent);
}

export function isEmpty(string: string) {
  return string.length === 0 || string.replace(/[\s\u2800\p{Cc}\p{Cf}\p{Cs}\p{Co}]/gu, "").length === 0;
}

// cleans a filename to make sure it is valid
export function cleanFilename(filename: string): string {
  let cleanFilename = filename;

  // Source - https://stackoverflow.com/a/48487959
  // Posted by Jason
  // Retrieved 2026-11-24, License - CC BY-SA 3.0
  // Further modified
  cleanFilename = cleanFilename.replace(/[\\/:*?\p{Cc}"<>|]/gu, "").trim();

  // Make sure the cleaned filename doesn't exceed 240 characters
  const filenameArray = Array.from(new Intl.Segmenter().segment(cleanFilename)).map((s) => s.segment);
  cleanFilename = filenameArray.slice(0, 240).join("");

  // Remove trailing periods and whitespace
  cleanFilename = cleanFilename.replace(/[.\s]+$/, "");

  return cleanFilename;
}
