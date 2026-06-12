import type { Express } from "express";
import request from "supertest";
import { createApp } from "../../src/app";
import { buildFrames } from "../helpers/mp3Fixtures";

const CBR = { bitrateKbps: 128, sampleRateHz: 44100 } as const;

function makeApp(): Express {
  return createApp();
}

describe("POST /file-upload", () => {
  it("returns the frame count for a multipart file upload", async () => {
    const app = makeApp();
    const mp3 = buildFrames(120, CBR);

    const response = await request(app)
      .post("/file-upload")
      .attach("file", mp3, {
        filename: "sample.mp3",
        contentType: "audio/mpeg",
      });

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/application\/json/);
    expect(response.body).toEqual({ frameCount: 120 });
  });

  it("rejects a non-multipart request with 400", async () => {
    const app = makeApp();

    const response = await request(app)
      .post("/file-upload")
      .set("Content-Type", "application/octet-stream")
      .send(buildFrames(10, CBR));

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty("error");
  });

  it("rejects a multipart request with no file part with 400", async () => {
    const app = makeApp();

    const response = await request(app)
      .post("/file-upload")
      .field("note", "no file attached");

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty("error");
  });

  it("rejects an upload carrying more than one file with 400", async () => {
    const app = makeApp();
    const mp3 = buildFrames(120, CBR);

    const response = await request(app)
      .post("/file-upload")
      .attach("file", mp3, {
        filename: "first.mp3",
        contentType: "audio/mpeg",
      })
      .attach("file", mp3, {
        filename: "second.mp3",
        contentType: "audio/mpeg",
      });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty("error");
  });

  it("rejects a file with no MP3 frames with 422", async () => {
    const app = makeApp();
    const notMp3 = Buffer.from(
      "this is plainly not an mp3 file at all".repeat(8),
    );

    const response = await request(app)
      .post("/file-upload")
      .attach("file", notMp3, {
        filename: "not.mp3",
        contentType: "audio/mpeg",
      });

    expect(response.status).toBe(422);
    expect(response.body).toHaveProperty("error");
  });
});

describe("routing", () => {
  it("responds to the health check", async () => {
    const response = await request(makeApp()).get("/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("returns a JSON 404 for unknown routes", async () => {
    const response = await request(makeApp()).get("/does-not-exist");
    expect(response.status).toBe(404);
    expect(response.body).toHaveProperty("error");
  });
});
