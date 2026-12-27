import { Buffer } from "node:buffer";

const HEADER_SIZE = 27;

/** Splits the Ogg stream ffmpeg writes back into single Opus packets. */
export default class OggOpusReader {
  private buffer: Buffer = Buffer.alloc(0);
  /** The start of a packet that continues on the next page. */
  private partial: Buffer[] = [];
  /** The first two packets describe the stream instead of being audio. */
  private headersLeft = 2;

  push(chunk: Buffer): Buffer[] {
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, chunk]) : chunk;
    const packets: Buffer[] = [];
    while (this.buffer.length >= HEADER_SIZE) {
      if (this.buffer.toString("latin1", 0, 4) !== "OggS") throw new Error("Not an Ogg stream");
      const segments = this.buffer[26];
      const dataStart = HEADER_SIZE + segments;
      if (this.buffer.length < dataStart) break;
      const lacing = this.buffer.subarray(HEADER_SIZE, dataStart);
      const pageEnd = dataStart + lacing.reduce((a, b) => a + b, 0);
      if (this.buffer.length < pageEnd) break;

      let start = dataStart;
      let end = dataStart;
      for (const length of lacing) {
        end += length;
        // 255 means the packet goes on in the next segment.
        if (length === 255) continue;
        this.partial.push(this.buffer.subarray(start, end));
        start = end;
        const packet = Buffer.concat(this.partial);
        this.partial = [];
        if (this.headersLeft > 0) this.headersLeft--;
        else if (packet.length) packets.push(packet);
      }
      if (end > start) this.partial.push(Buffer.from(this.buffer.subarray(start, end)));
      this.buffer = this.buffer.subarray(pageEnd);
    }
    return packets;
  }
}
