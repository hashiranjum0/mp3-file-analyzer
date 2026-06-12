import { Mp3FrameCounter } from "../../src/mp3/frameCounter";
import {
  buildFrame,
  buildFrames,
  buildId3v1Tag,
  buildId3v2Tag,
  chunk,
  countFramesInBuffer,
} from "../helpers/mp3Fixtures";

const CBR = { bitrateKbps: 128, sampleRateHz: 44100 } as const;

describe("Mp3FrameCounter / countFramesInBuffer", () => {
  it("counts a stream of constant-bitrate frames", () => {
    expect(countFramesInBuffer(buildFrames(50, CBR))).toBe(50);
  });

  it("counts zero frames for an empty buffer", () => {
    expect(countFramesInBuffer(Buffer.alloc(0))).toBe(0);
  });

  it("does not count MPEG-2 frames (out of scope)", () => {
    // Hand-built MPEG-2 Layer III frame header — a valid MPEG frame, but not
    // MPEG Version 1, so it is intentionally out of scope and must not count.
    //   byte0 = 0xFF                 frame sync
    //   byte1 = 0b1111_0011 (0xF3)   sync | version=MPEG-2(10) | layer=III(01)
    //   byte2 = 0b1000_0000 (0x80)   bitrate idx 8 | sr idx 0 | pad 0
    const frame = Buffer.alloc(208, 0x00);
    frame[0] = 0xff;
    frame[1] = 0xf3;
    frame[2] = 0x80;
    const buffer = Buffer.concat(Array.from({ length: 10 }, () => frame));
    expect(countFramesInBuffer(buffer)).toBe(0);
  });

  it("counts variable-bitrate frames of differing lengths", () => {
    const buffer = Buffer.concat([
      buildFrame({ bitrateKbps: 128, sampleRateHz: 44100 }),
      buildFrame({ bitrateKbps: 320, sampleRateHz: 44100 }),
      buildFrame({ bitrateKbps: 32, sampleRateHz: 44100 }),
      buildFrame({ bitrateKbps: 192, sampleRateHz: 44100, padding: true }),
    ]);
    expect(countFramesInBuffer(buffer)).toBe(4);
  });

  it("skips a leading ID3v2 tag", () => {
    const buffer = Buffer.concat([buildId3v2Tag(2000), buildFrames(10, CBR)]);
    expect(countFramesInBuffer(buffer)).toBe(10);
  });

  it("skips a leading ID3v2 tag that declares a footer", () => {
    const buffer = Buffer.concat([
      buildId3v2Tag(500, true),
      buildFrames(7, CBR),
    ]);
    expect(countFramesInBuffer(buffer)).toBe(7);
  });

  it("ignores leading garbage before the first sync", () => {
    const buffer = Buffer.concat([Buffer.alloc(64, 0x00), buildFrames(5, CBR)]);
    expect(countFramesInBuffer(buffer)).toBe(5);
  });

  it("resynchronises past garbage between frames", () => {
    const buffer = Buffer.concat([
      buildFrames(3, CBR),
      Buffer.alloc(32, 0x55), // junk that is not a valid header
      buildFrames(3, CBR),
    ]);
    expect(countFramesInBuffer(buffer)).toBe(6);
  });

  it("counts a truncated final frame at end of input", () => {
    const full = buildFrames(4, CBR);
    const truncated = full.subarray(0, full.length - 100); // last frame cut short
    expect(countFramesInBuffer(truncated)).toBe(4);
  });

  it("is unaffected by a trailing ID3v1 tag", () => {
    const buffer = Buffer.concat([buildFrames(12, CBR), buildId3v1Tag()]);
    expect(countFramesInBuffer(buffer)).toBe(12);
  });

  it("counts zero frames for a file that is only an ID3v2 tag", () => {
    expect(countFramesInBuffer(buildId3v2Tag(500))).toBe(0);
  });

  it("counts zero frames — and terminates promptly — for an all-0xFF buffer", () => {
    // Every offset looks like a sync (0xFF, 0xFF) but never decodes to a valid
    // MPEG-1 Layer III header, so the parser must resync past all of it without
    // quadratic blow-up. A generous buffer guards against accidental O(n^2).
    expect(countFramesInBuffer(Buffer.alloc(500_000, 0xff))).toBe(0);
  });

  describe("chunked input", () => {
    // Feeding the same bytes in different chunk sizes must yield the same count,
    // including splits that land inside a header or mid-frame.
    const data = Buffer.concat([buildId3v2Tag(300), buildFrames(40, CBR)]);

    it.each([1, 7, 1024])(
      "produces a stable count with chunk size %i",
      (size) => {
        const counter = new Mp3FrameCounter();
        for (const piece of chunk(data, size)) {
          counter.update(piece);
        }
        expect(counter.end()).toBe(40);
      },
    );
  });

  it("reports the total number of bytes received", () => {
    const data = buildFrames(3, CBR);
    const counter = new Mp3FrameCounter();
    counter.update(data);
    counter.end();
    expect(counter.bytesReceived).toBe(data.length);
  });

  it("is idempotent across repeated end() calls", () => {
    const counter = new Mp3FrameCounter();
    counter.update(buildFrames(2, CBR));
    expect(counter.end()).toBe(2);
    expect(counter.end()).toBe(2);
  });
});
