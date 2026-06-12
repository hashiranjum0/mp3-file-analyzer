import { PassThrough } from "node:stream";
import type { Request } from "express";
import { countFramesInFile } from "../../src/services/mp3UploadService";
import { BadRequestError } from "../../src/errors";

/**
 * A minimal stand-in for an incoming multipart request: a real stream (so it
 * can be piped through busboy) carrying just enough of the Express `Request`
 * surface that `countFramesInFile` will accept it and start parsing. Returned
 * as a PassThrough so the test can write a partial body and then abort it.
 */
function makeMultipartRequest(boundary: string): PassThrough & {
  headers: Record<string, string>;
  is: (type: string) => string | false;
} {
  const req = new PassThrough() as PassThrough & {
    headers: Record<string, string>;
    is: (type: string) => string | false;
  };
  req.headers = {
    "content-type": `multipart/form-data; boundary=${boundary}`,
  };
  req.is = (type: string) =>
    type.includes("multipart") ? "multipart/form-data" : false;
  return req;
}

describe("countFramesInFile — client disconnect", () => {
  it("rejects with BadRequestError (and does not hang) when the request aborts mid-upload", async () => {
    const boundary = "----testboundary";
    const req = makeMultipartRequest(boundary);

    const promise = countFramesInFile(req as unknown as Request);

    // Begin a file part, then drop the connection before the body is finished.
    // The closing boundary never arrives, so without abort propagation the
    // parser would wait on this stream forever.
    req.write(
      `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="file"; filename="track.mp3"\r\n` +
        `Content-Type: audio/mpeg\r\n\r\n` +
        "partial body bytes",
    );
    req.destroy(new Error("client disconnected"));

    await expect(promise).rejects.toBeInstanceOf(BadRequestError);
  });
});
