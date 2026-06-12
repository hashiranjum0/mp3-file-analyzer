/**
 * POST /file-upload — counts the frames in an uploaded MP3 and returns
 * { "frameCount": <number> }.
 */

import { Request, Response, Router } from "express";
import { countFramesInFile } from "../services/mp3UploadService";
import type { MediaInfoResponse } from "../responses";

export function createFileUploadRouter(): Router {
  const router = Router();

  router.post(
    "/file-upload",
    async (req: Request, res: Response<MediaInfoResponse>) => {
      const frameCount = await countFramesInFile(req);
      res.status(200).json({ frameCount });
    },
  );

  return router;
}
