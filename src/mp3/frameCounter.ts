/**
 * Streaming counter for MPEG-1 Layer III frames. Fed chunks as they arrive and
 * counts complete frames incrementally, keeping at most one in-progress frame
 * plus the latest chunk in memory.
 */

import { FRAME_HEADER_LENGTH } from "./constants";
import { decodeFrameHeader, hasFrameSync } from "./frameHeader";

/** ID3v2 tag header length, in bytes. */
const ID3V2_HEADER_LENGTH = 10;
/** ID3v2 footer length, in bytes. */
const ID3V2_FOOTER_LENGTH = 10;

export class Mp3FrameCounter {
  /** Bytes received but not yet consumed. */
  private pending: Buffer = Buffer.alloc(0);
  /** Complete frames counted so far. */
  private frameCount = 0;
  /** Total bytes fed in. */
  private totalBytes = 0;
  /** ID3 tag bytes still to discard. */
  private bytesToSkip = 0;
  /** Whether the leading ID3v2 tag has been handled. */
  private leadingTagResolved = false;

  /** Feed the next chunk of bytes. */
  public update(chunk: Buffer): void {
    if (chunk.length === 0) {
      return;
    }
    this.totalBytes += chunk.length;
    this.pending =
      this.pending.length === 0 ? chunk : Buffer.concat([this.pending, chunk]);
    this.parse(false);
  }

  /** Signal end of input and return the final count. */
  public end(): number {
    this.parse(true);
    this.pending = Buffer.alloc(0);
    return this.frameCount;
  }

  /** Bytes received so far. */
  public get bytesReceived(): number {
    return this.totalBytes;
  }

  /** Consume as many complete frames from `pending` as possible. */
  private parse(isEnd: boolean): void {
    let offset = 0;

    for (;;) {
      // Discard any ID3 tag bytes still pending.
      if (this.bytesToSkip > 0) {
        const available = this.pending.length - offset;
        const skip = Math.min(this.bytesToSkip, available);
        offset += skip;
        this.bytesToSkip -= skip;
        if (this.bytesToSkip > 0) {
          break; // Need more data to finish the tag.
        }
      }

      // Resolve a leading ID3v2 tag once, before any frames.
      if (!this.leadingTagResolved) {
        if (this.pending.length < ID3V2_HEADER_LENGTH) {
          if (!isEnd) break; // Wait for enough bytes to inspect.
          this.leadingTagResolved = true; // Too short to be a tag.
          continue;
        }
        const tagLength = readId3v2TagLength(this.pending, 0);
        this.leadingTagResolved = true;
        if (tagLength > 0) {
          this.bytesToSkip = tagLength;
          continue; // re-enter loop and consume tag bytes.
        }
      }

      // Decode a frame header.
      const remaining = this.pending.length - offset;
      if (remaining < FRAME_HEADER_LENGTH) {
        break; // Not enough bytes for a header yet.
      }

      const header = decodeFrameHeader(this.pending, offset);
      if (header === null) {
        // Not a frame here — jump to the next sync candidate.
        offset = nextSyncOffset(this.pending, offset + 1);
        continue;
      }

      if (remaining < header.frameLength) {
        // Frame runs past what we have. Count it only if the stream has ended.
        if (isEnd) {
          this.frameCount++;
        }
        break;
      }

      this.frameCount++;
      offset += header.frameLength;
    }

    this.pending = this.pending.subarray(offset);
  }
}

/** If an ID3v2 tag starts at `offset`, return its total length else 0. */
function readId3v2TagLength(buffer: Buffer, offset: number): number {
  const isId3 =
    buffer[offset] === 0x49 && // 'I'
    buffer[offset + 1] === 0x44 && // 'D'
    buffer[offset + 2] === 0x33; // '3'
  if (!isId3) {
    return 0;
  }

  // Size is a 28-bit synchsafe integer: 7 bits per byte, high bit always clear.
  const size =
    ((buffer[offset + 6] & 0x7f) << 21) |
    ((buffer[offset + 7] & 0x7f) << 14) |
    ((buffer[offset + 8] & 0x7f) << 7) |
    (buffer[offset + 9] & 0x7f);

  const flags = buffer[offset + 5];
  const hasFooter = (flags & 0x10) !== 0;

  return ID3V2_HEADER_LENGTH + size + (hasFooter ? ID3V2_FOOTER_LENGTH : 0);
}

/** Offset of the next possible frame sync at or after `from`, else the last byte. */
function nextSyncOffset(buffer: Buffer, from: number): number {
  for (let i = from; i + 1 < buffer.length; i++) {
    if (hasFrameSync(buffer, i)) {
      return i;
    }
  }
  // Keep the last byte: it may be the 1111 1111 of a sync that is split across chunks.
  return Math.max(from, buffer.length - 1);
}
