/**
 * Decoding and validation of a single MPEG-1 Layer III frame header.
 *
 * An MPEG-1 Layer III frame begins with a 4-byte header laid out as follows
 *
 * ```
 *  AAAAAAAA AAABBCCD EEEEFFGH IIJJKLMM
 * ```
 *
 *  A (11) frame sync (all bits set)        F (2) sampling-rate index
 *  B (2)  MPEG version id                  G (1) padding bit
 *  C (2)  layer description                H (1) private bit
 *  D (1)  protection bit                   I (2) channel mode
 *  E (4)  bitrate index                    J..M  remaining fields (unused here)
 */

import {
  FRAME_HEADER_LENGTH,
  MPEG1_LAYER3_BITRATES_KBPS,
  MPEG1_LAYER3_FRAME_LENGTH_COEFFICIENT,
  MPEG1_SAMPLE_RATES_HZ,
  MpegLayer,
  MpegVersion,
} from "./constants";

/** A decoded, validated MPEG-1 Layer III frame header. */
export interface FrameHeader {
  /** Total length of the frame in bytes, including this header. */
  readonly frameLength: number;
  /** Bitrate of the frame in bits per second. */
  readonly bitrateBps: number;
  /** Sampling rate of the frame in Hz. */
  readonly sampleRateHz: number;
  /** Whether the frame carries a single padding byte: 1 if present, else 0. */
  readonly padding: number;
}

export function decodeFrameHeader(
  buffer: Buffer,
  offset: number,
): FrameHeader | null {
  if (offset + FRAME_HEADER_LENGTH > buffer.length) {
    return null;
  }

  if (!hasFrameSync(buffer, offset)) {
    return null;
  }

  const byte1 = buffer[offset + 1];
  const byte2 = buffer[offset + 2];

  const version = (byte1 >> 3) & 0b11; //AAABBCCD, need BB so shift by 3, with mask 0000 0011
  const layer = (byte1 >> 1) & 0b11; //AAABBCCD, need CC so shift by 1, with mask 0000 0011
  if (version !== MpegVersion.MPEG_1 || layer !== MpegLayer.LAYER_III) {
    return null;
  }

  const bitrateIndex = (byte2 >> 4) & 0b1111; // EEEEFFGH, need EEEE so shift by 4, with mask 0000 1111
  const sampleRateIndex = (byte2 >> 2) & 0b11; // EEEEFFGH, need FF so shift by 2, with mask 0000 0011
  const padding = (byte2 >> 1) & 0b1; // EEEEFFGH, need G so shift by 1, with mask 0000 0001. 1 if a padding byte is present, else 0.

  const bitrateKbps = MPEG1_LAYER3_BITRATES_KBPS[bitrateIndex];
  const sampleRateHz = MPEG1_SAMPLE_RATES_HZ[sampleRateIndex];
  if (bitrateKbps == null || sampleRateHz == null) {
    return null;
  }

  const bitrateBps = bitrateKbps * 1000;
  const frameLength =
    Math.floor(
      (MPEG1_LAYER3_FRAME_LENGTH_COEFFICIENT * bitrateBps) / sampleRateHz,
    ) + padding;

  return { frameLength, bitrateBps, sampleRateHz, padding };
}

/** Validity check for the 11-bit frame sync at offset. */
export function hasFrameSync(buffer: Buffer, offset: number): boolean {
  return (
    offset + 1 < buffer.length &&
    buffer[offset] === 0xff &&
    (buffer[offset + 1] & 0xe0) === 0xe0 //1110 0000
  );
}
