import assert from "node:assert/strict";
import { test } from "node:test";
import OggOpusReader from "../dist/utils/oggOpus.js";

function page(lacing, data) {
  const header = Buffer.alloc(27);
  header.write("OggS");
  header[26] = lacing.length;
  return Buffer.concat([header, Buffer.from(lacing), data]);
}

const headers = Buffer.concat([page([8], Buffer.from("OpusHead")), page([8], Buffer.from("OpusTags"))]);

test("finds packets, whatever size the chunks are", () => {
  const long = Buffer.alloc(300, 7);
  const stream = Buffer.concat([headers, page([3, 255, 45], Buffer.concat([Buffer.from("abc"), long]))]);
  for (const size of [1, 10, 1000]) {
    const reader = new OggOpusReader();
    const packets = [];
    for (let i = 0; i < stream.length; i += size) packets.push(...reader.push(stream.subarray(i, i + size)));
    assert.deepEqual(packets, [Buffer.from("abc"), long]);
  }
});

test("joins a packet that's split over two pages", () => {
  const reader = new OggOpusReader();
  const packets = reader.push(
    Buffer.concat([headers, page([255], Buffer.alloc(255, 1)), page([5], Buffer.alloc(5, 1))]),
  );
  assert.deepEqual(packets, [Buffer.alloc(260, 1)]);
});

test("complains about anything else", () => {
  assert.throws(() => new OggOpusReader().push(Buffer.alloc(30)), /Ogg/);
});
