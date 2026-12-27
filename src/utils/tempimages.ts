import { lstat, readdir, rm, stat, writeFile } from "node:fs/promises";
import type { OutgoingFile } from "../bro/types.ts";
import logger from "./logger.ts";
import { getEnv } from "./runtime.ts";

type SizeSuffix = "K" | "M" | "G" | "T";
type FileStats = {
  name: string;
  size: number;
  ctime: Date;
};

let dirSizeCache: number;
let threshold: number | undefined;

/** Saves a file that's too big for Bro app to the web server's folder. Returns its address. */
export async function upload(file: OutgoingFile, tempdir: string) {
  const filename = `${Math.random().toString(36).substring(2, 15)}.${file.name.split(".").at(-1)}`;
  await writeFile(`${tempdir}/${filename}`, file.contents);

  if (threshold) {
    const size = dirSizeCache + file.contents.length;
    dirSizeCache = size;
    await removeOldImages(size, tempdir);
  }

  return `${getEnv("TMP_DOMAIN") || "https://tmp.esmbot.net"}/${filename}`;
}

async function removeOldImages(s: number, tempdir: string) {
  if (!threshold) return;
  let size = s;
  if (size > threshold) {
    const files = (await readdir(tempdir)).map(async (file) => {
      const stats = await lstat(`${tempdir}/${file}`);
      if (stats.isSymbolicLink()) return;
      return {
        name: file,
        size: stats.size,
        ctime: stats.ctime,
      } as FileStats;
    });

    const resolvedFiles = await Promise.all(files);
    const oldestFiles = resolvedFiles
      .filter((item): item is FileStats => !!item)
      .sort((a, b) => a.ctime.getTime() - b.ctime.getTime());

    do {
      if (!oldestFiles[0]) break;
      await rm(`${tempdir}/${oldestFiles[0].name}`);
      logger.log(`Removed oldest image file: ${oldestFiles[0].name}`);
      size -= oldestFiles[0].size;
      oldestFiles.shift();
    } while (size > threshold);

    const newSize = oldestFiles.reduce((a, b) => {
      return a + b.size;
    }, 0);
    dirSizeCache = newSize;
  }
}

export async function parseThreshold(tempdir: string, inThreshold: string) {
  const matched = inThreshold.match(/(\d+)([KMGT])/);
  const sizes = {
    K: 1024,
    M: 1048576,
    G: 1073741824,
    T: 1099511627776,
  };
  if (matched?.[1] && matched[2]) {
    threshold = Number(matched[1]) * sizes[matched[2] as SizeSuffix];
  } else {
    logger.error("Invalid THRESHOLD config.");
    threshold = undefined;
  }
  const dirstat = (await readdir(tempdir)).map((file) => {
    return stat(`${tempdir}/${file}`).then((stats) => stats.size);
  });
  const size = await Promise.all(dirstat);
  const reduced = size.reduce((a, b) => {
    return a + b;
  }, 0);
  dirSizeCache = reduced;
}
