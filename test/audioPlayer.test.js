import assert from "node:assert/strict";
import { test } from "node:test";
import { readError } from "../dist/utils/audioPlayer.js";

test("shows why a song failed without its address", () => {
  const url = `https://audio.example/play?key=${"a".repeat(2000)}`;
  assert.equal(
    readError(`[https @ 0x55d0] HTTP error 403 Forbidden\n${url}: Server returned 403 Forbidden (access denied)\n`),
    "Server returned 403 Forbidden (access denied)",
  );
  assert.equal(
    readError(`[in#0 @ 0x55d0] Error opening input: Invalid data found when processing input\n`),
    "Error opening input: Invalid data found when processing input",
  );
  assert.equal(readError(""), "");
});
