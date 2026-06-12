/** HTTP error types. The status code is what the error handler responds with. */

export class HttpError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
  }
}

/** 400 — the client sent something we can't process. */
export class BadRequestError extends HttpError {
  constructor(message: string) {
    super(400, message);
    this.name = "BadRequestError";
  }
}

/** 422 — the upload was received but isn't a valid MP3. */
export class UnprocessableEntityError extends HttpError {
  constructor(message: string) {
    super(422, message);
    this.name = "UnprocessableEntityError";
  }
}
