/** Renders every failure as JSON: `{ "error": "<message>" }`. */

import { NextFunction, Request, Response } from "express";
import { HttpError } from "../errors";
import type { ErrorResponse } from "../responses";

/** 404 for requests that matched no route. */
export function notFoundHandler(
  req: Request,
  res: Response<ErrorResponse>,
): void {
  res.status(404).json({
    error: `Not found: ${req.method} ${req.path}. Use POST /file-upload to analyze an MP3 file.`,
  });
}

/**
 * Known HttpErrors use their status code; anything else becomes a generic 500
 * so internals aren't leaked.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response<ErrorResponse>,
  _next: NextFunction,
): void {
  if (res.headersSent) {
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  // Unexpected error — todo: log to a monitoring service.
  res.status(500).json({ error: "Internal server error." });
}
