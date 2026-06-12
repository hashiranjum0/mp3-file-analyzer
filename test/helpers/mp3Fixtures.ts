/**
 * Helpers for constructing synthetic MPEG-1 Layer III data in tests.
 *
 * Building frames by hand (rather than committing a binary fixture) keeps the
 * test inputs fully transparent: every byte is explained here, and the
 * expected frame counts follow directly from the bytes we emit. The frame
 * layout mirrors the one decoded in `src/mp3/frameHeader.ts`:
 *
 * ```
 *  AAAAAAAA AAABBCCD EEEEFFGH IIJJKLMM
 * ```
 */

import { Mp3FrameCounter } from "../../src/mp3/frameCounter";

/** MPEG-1 Layer III bitrate (kbps) -> 4-bit header index. */
const BITRATE_INDEX: Readonly<Record<number, number>> = {
  32: 1,
  40: 2,
  48: 3,
  56: 4,
  64: 5,
  80: 6,
  96: 7,
  112: 8,
  128: 9,
  160: 10,
  192: 11,
  224: 12,
  256: 13,
  320: 14,
};

/** MPEG-1 sample rate (Hz) -> 2-bit header index. */
const SAMPLE_RATE_INDEX: Readonly<Record<number, number>> = {
  44100: 0,
  48000: 1,
  32000: 2,
};

const SAMPLES_PER_FRAME = 1152;

export interface FrameOptions {
  /** Bitrate in kbps. Must be a valid MPEG-1 Layer III value. */
  bitrateKbps: number;
  /** Sample rate in Hz. Must be a valid MPEG-1 value. */
  sampleRateHz: number;
  /** Whether to set the padding bit (adds one byte to the frame). */
  padding?: boolean;
}

/** Compute the byte length of a frame with the given parameters. */
export function frameLength({
  bitrateKbps,
  sampleRateHz,
  padding = false,
}: FrameOptions): number {
  return (
    Math.floor(
      ((SAMPLES_PER_FRAME / 8) * (bitrateKbps * 1000)) / sampleRateHz,
    ) + (padding ? 1 : 0)
  );
}

/**
 * Build a single, self-consistent MPEG-1 Layer III frame.
 *
 * The 4-byte header encodes the requested bitrate/sample rate/padding; the
 * remainder of the frame is filler. The filler bytes are irrelevant to frame
 * counting because the parser advances by the computed frame length rather
 * than scanning the body.
 */
export function buildFrame(options: FrameOptions): Buffer {
  const { bitrateKbps, sampleRateHz, padding = false } = options;

  const bitrateIndex = BITRATE_INDEX[bitrateKbps];
  const sampleRateIndex = SAMPLE_RATE_INDEX[sampleRateHz];
  if (bitrateIndex === undefined || sampleRateIndex === undefined) {
    throw new Error(
      `Invalid frame parameters: ${bitrateKbps}kbps @ ${sampleRateHz}Hz`,
    );
  }

  const length = frameLength(options);
  const frame = Buffer.alloc(length, 0x00);

  // Byte 0: frame sync (high 8 bits, all set).
  frame[0] = 0xff;
  // Byte 1: sync(3 high bits) | version=MPEG1(11) | layer=III(01) | protection=1.
  frame[1] = 0b1111_1011;
  // Byte 2: bitrate(4) | sample rate(2) | padding(1) | private(1).
  frame[2] =
    (bitrateIndex << 4) | (sampleRateIndex << 2) | ((padding ? 1 : 0) << 1);
  // Byte 3: channel mode etc. — unused by the counter; leave as zero.
  frame[3] = 0x00;

  return frame;
}

/** Concatenate `count` identical frames into a single buffer. */
export function buildFrames(count: number, options: FrameOptions): Buffer {
  return Buffer.concat(
    Array.from({ length: count }, () => buildFrame(options)),
  );
}

/**
 * Build a minimal ID3v2 tag with a body of `bodySize` filler bytes.
 *
 * @param bodySize Number of bytes in the tag body (excluding the 10-byte
 *   header and any footer).
 * @param withFooter Whether to set the footer flag and append a 10-byte footer.
 */
export function buildId3v2Tag(bodySize: number, withFooter = false): Buffer {
  const header = Buffer.alloc(10, 0x00);
  header[0] = 0x49; // 'I'
  header[1] = 0x44; // 'D'
  header[2] = 0x33; // '3'
  header[3] = 0x04; // version major
  header[4] = 0x00; // version minor
  header[5] = withFooter ? 0x10 : 0x00; // flags (bit 4 = footer present)

  // Size is a 28-bit synchsafe integer across bytes 6..9 (7 bits each).
  header[6] = (bodySize >> 21) & 0x7f;
  header[7] = (bodySize >> 14) & 0x7f;
  header[8] = (bodySize >> 7) & 0x7f;
  header[9] = bodySize & 0x7f;

  const body = Buffer.alloc(bodySize, 0x00);
  const parts = [header, body];
  if (withFooter) {
    const footer = Buffer.alloc(10, 0x00);
    footer[0] = 0x33; // '3'
    footer[1] = 0x44; // 'D'
    footer[2] = 0x49; // 'I' (footer identifier is "3DI")
    parts.push(footer);
  }
  return Buffer.concat(parts);
}

/**
 * Build a 128-byte ID3v1 tag (the legacy tag that sits at the very end of a
 * file). It begins with the ASCII marker "TAG" and is followed by text fields;
 * it is not a frame and must not affect the count.
 */
export function buildId3v1Tag(): Buffer {
  const tag = Buffer.alloc(128, 0x20); // space-filled text fields
  tag.write("TAG", 0, "ascii");
  tag.write("A title", 3, "ascii");
  return tag;
}

/**
 * Split a buffer into chunks of (at most) `chunkSize` bytes — used to simulate
 * a request arriving over several stream events, including splits that fall in
 * the middle of a frame header.
 */
export function chunk(buffer: Buffer, chunkSize: number): Buffer[] {
  if (chunkSize <= 0) {
    throw new Error("chunkSize must be positive");
  }
  const chunks: Buffer[] = [];
  for (let i = 0; i < buffer.length; i += chunkSize) {
    chunks.push(buffer.subarray(i, i + chunkSize));
  }
  return chunks;
}

/** Count frames in a complete in-memory buffer. */
export function countFramesInBuffer(buffer: Buffer): number {
  const counter = new Mp3FrameCounter();
  counter.update(buffer);
  return counter.end();
}
