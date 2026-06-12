/**
 * File-upload logic: pulls the file out of a multipart request, streams it
 * through the frame counter, and validates the result.
 */

import busboy from "busboy";
import type { Request } from "express";
import { pipeline } from "node:stream/promises";
import { BadRequestError, UnprocessableEntityError } from "../errors";
import { Mp3FrameCounter } from "../mp3/frameCounter";

export async function countFramesInFile(req: Request): Promise<number> {
  if (!req.is("multipart/form-data")) {
    throw new BadRequestError("Request must be multipart/form-data.");
  }

  const counter = new Mp3FrameCounter();
  await streamUploadedFile(req, counter);
  const frameCount = counter.end();

  if (counter.bytesReceived === 0) {
    throw new BadRequestError("No file uploaded.");
  }

  if (frameCount === 0) {
    throw new UnprocessableEntityError(
      "Uploaded file is not a valid MPEG-1 Layer III MP3.",
    );
  }

  return frameCount;
}

/** Stream the uploaded file into the counter until the request is consumed. */
async function streamUploadedFile(
  req: Request,
  counter: Mp3FrameCounter,
): Promise<void> {
  let tooManyFiles = false;

  try {
    const busboyStream = busboy({
      headers: req.headers,
      limits: { files: 1 },
    });

    busboyStream.on("file", (_name, fileStream) => {
      fileStream.on("data", (chunk: Buffer) => counter.update(chunk));
      fileStream.on("error", () => undefined);
    });

    busboyStream.on("filesLimit", () => {
      tooManyFiles = true;
    });

    await pipeline(req, busboyStream);
  } catch (err) {
    throw new BadRequestError(
      `Failed to parse upload: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  if (tooManyFiles) {
    throw new BadRequestError("Exactly one file is expected per upload.");
  }
}
