/** JSON response shapes returned by the API. */

/** Successful `POST /file-upload` body. */
export interface MediaInfoResponse {
  frameCount: number;
}

/** Body of any error response (4xx / 5xx). */
export interface ErrorResponse {
  error: string;
}
