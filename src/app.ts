/**
 * Builds the Express app separately from server startup, so tests can use it
 * without binding a port.
 */

import express, { Express, Request, Response } from "express";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { createFileUploadRouter } from "./routes/fileUpload";

export function createApp(): Express {
  const app = express();

  // Health check.
  app.get("/health", (_req: Request, res: Response) => {
    res.status(200).json({ status: "ok" });
  });

  app.use(createFileUploadRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
