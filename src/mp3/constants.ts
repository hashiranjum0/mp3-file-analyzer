/**
 * Lookup tables for decoding MPEG-1 Layer III frame headers. Only this format
 * is in scope; other versions/layers are rejected during validation.
 */

export const FRAME_HEADER_LENGTH = 4;

/** 2-bit version field. Only MPEG_1 is in scope. */
export const MpegVersion = {
  MPEG_2_5: 0b00,
  RESERVED: 0b01,
  MPEG_2: 0b10,
  MPEG_1: 0b11,
} as const;

/** 2-bit layer field. Only LAYER_III is in scope. */
export const MpegLayer = {
  RESERVED: 0b00,
  LAYER_III: 0b01,
  LAYER_II: 0b10,
  LAYER_I: 0b11,
} as const;

/** Bitrate (kbps) by 4-bit index. */
export const MPEG1_LAYER3_BITRATES_KBPS: ReadonlyArray<number | null> = [
  null, // 0000 - free
  32,
  40,
  48,
  56,
  64,
  80,
  96,
  112,
  128,
  160,
  192,
  224,
  256,
  320,
  null, // 1111 - bad
];

/** Sample rate (Hz) by 2-bit index. */
export const MPEG1_SAMPLE_RATES_HZ: ReadonlyArray<number | null> = [
  44100,
  48000,
  32000,
  null, // reserved
];

/** Samples per frame — fixed for this format, used to derive frame length. */
export const MPEG1_LAYER3_SAMPLES_PER_FRAME = 1152;

/**
 * Coefficient for the frame-length formula.
 */
export const MPEG1_LAYER3_FRAME_LENGTH_COEFFICIENT =
  MPEG1_LAYER3_SAMPLES_PER_FRAME / 8; // 144
