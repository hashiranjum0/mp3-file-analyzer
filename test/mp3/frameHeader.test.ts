import { decodeFrameHeader, hasFrameSync } from "../../src/mp3/frameHeader";
import { buildFrame, frameLength } from "../helpers/mp3Fixtures";

describe("hasFrameSync", () => {
  it("detects an 11-bit frame sync", () => {
    const buffer = Buffer.from([0xff, 0xfb, 0x00, 0x00]);
    expect(hasFrameSync(buffer, 0)).toBe(true);
  });

  it("rejects bytes without the full sync pattern", () => {
    expect(hasFrameSync(Buffer.from([0xff, 0x1f]), 0)).toBe(false); // top 3 bits not all set
    expect(hasFrameSync(Buffer.from([0xfe, 0xff]), 0)).toBe(false); // first byte not 0xff
  });

  it("returns false when there are not enough bytes", () => {
    expect(hasFrameSync(Buffer.from([0xff]), 0)).toBe(false);
  });
});

describe("decodeFrameHeader", () => {
  it("decodes a 128 kbps / 44.1 kHz frame", () => {
    const header = decodeFrameHeader(
      buildFrame({ bitrateKbps: 128, sampleRateHz: 44100 }),
      0,
    );

    expect(header).not.toBeNull();
    expect(header?.bitrateBps).toBe(128_000);
    expect(header?.sampleRateHz).toBe(44_100);
    expect(header?.padding).toBe(0);
    // floor(144 * 128000 / 44100) = 417
    expect(header?.frameLength).toBe(417);
  });

  it("accounts for the padding bit", () => {
    const unpadded = decodeFrameHeader(
      buildFrame({ bitrateKbps: 128, sampleRateHz: 44100 }),
      0,
    );
    const padded = decodeFrameHeader(
      buildFrame({ bitrateKbps: 128, sampleRateHz: 44100, padding: true }),
      0,
    );

    expect(padded?.padding).toBe(1);
    expect(padded?.frameLength).toBe((unpadded?.frameLength ?? 0) + 1);
  });

  it.each([
    [320, 44100],
    [320, 48000],
    [32, 32000],
    [192, 48000],
  ])(
    "matches the fixture length for %i kbps / %i Hz",
    (bitrateKbps, sampleRateHz) => {
      const header = decodeFrameHeader(
        buildFrame({ bitrateKbps, sampleRateHz }),
        0,
      );
      expect(header?.frameLength).toBe(
        frameLength({ bitrateKbps, sampleRateHz }),
      );
    },
  );

  it("decodes a frame at a non-zero offset", () => {
    const frame = buildFrame({ bitrateKbps: 128, sampleRateHz: 44100 });
    const buffer = Buffer.concat([Buffer.from([0x00, 0x00, 0x00]), frame]);
    expect(decodeFrameHeader(buffer, 3)?.frameLength).toBe(417);
  });

  it("rejects every MPEG version other than Version 1 (out of scope)", () => {
    const mpeg2 = buildFrame({ bitrateKbps: 128, sampleRateHz: 44100 });
    mpeg2[1] = 0b1111_0011; // version bits -> 10 (MPEG-2)
    expect(decodeFrameHeader(mpeg2, 0)).toBeNull();

    const mpeg25 = buildFrame({ bitrateKbps: 128, sampleRateHz: 44100 });
    mpeg25[1] = 0b1110_0011; // version bits -> 00 (MPEG-2.5)
    expect(decodeFrameHeader(mpeg25, 0)).toBeNull();

    const reservedVersion = buildFrame({
      bitrateKbps: 128,
      sampleRateHz: 44100,
    });
    reservedVersion[1] = 0b1110_1011; // version bits -> 01 (reserved)
    expect(decodeFrameHeader(reservedVersion, 0)).toBeNull();
  });

  it("rejects every layer other than Layer III (out of scope)", () => {
    const layerII = buildFrame({ bitrateKbps: 128, sampleRateHz: 44100 });
    layerII[1] = 0b1111_1101; // layer bits -> 10 (Layer II)
    expect(decodeFrameHeader(layerII, 0)).toBeNull();

    const layerI = buildFrame({ bitrateKbps: 128, sampleRateHz: 44100 });
    layerI[1] = 0b1111_1111; // layer bits -> 11 (Layer I)
    expect(decodeFrameHeader(layerI, 0)).toBeNull();

    const reservedLayer = buildFrame({ bitrateKbps: 128, sampleRateHz: 44100 });
    reservedLayer[1] = 0b1111_1001; // layer bits -> 00 (reserved)
    expect(decodeFrameHeader(reservedLayer, 0)).toBeNull();
  });

  it("rejects the free (0000) and bad (1111) bitrate indices", () => {
    const free = buildFrame({ bitrateKbps: 128, sampleRateHz: 44100 });
    free[2] = free[2] & 0b0000_1111; // clear bitrate nibble -> 0000
    expect(decodeFrameHeader(free, 0)).toBeNull();

    const bad = buildFrame({ bitrateKbps: 128, sampleRateHz: 44100 });
    bad[2] = bad[2] | 0b1111_0000; // set bitrate nibble -> 1111
    expect(decodeFrameHeader(bad, 0)).toBeNull();
  });

  it("rejects the reserved sample-rate index", () => {
    const frame = buildFrame({ bitrateKbps: 128, sampleRateHz: 44100 });
    frame[2] = frame[2] | 0b0000_1100; // sample-rate bits -> 11 (reserved)
    expect(decodeFrameHeader(frame, 0)).toBeNull();
  });

  it("returns null when fewer than four bytes are available", () => {
    expect(decodeFrameHeader(Buffer.from([0xff, 0xfb, 0x90]), 0)).toBeNull();
  });

  it("returns null when there is no sync at the offset", () => {
    expect(
      decodeFrameHeader(Buffer.from([0x00, 0x00, 0x00, 0x00]), 0),
    ).toBeNull();
  });
});
