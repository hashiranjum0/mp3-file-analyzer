# MP3 File Analyzer

An HTTP API that counts the number of audio frames in an **MPEG Version 1
Audio Layer III** (`.mp3`) file.

Frames are parsed by hand from each header's bitrate, sample rate and padding —
no third-party MP3 library is used. The parser is fully streaming, so it handles arbitrarily large uploads with bounded memory.

## Requirements

- **Node.js ≥ 18**
- npm

## Running the application

```bash
npm install        # install dependencies

npm run dev        # development: run TypeScript directly via ts-node
```

To run a production build instead:

```bash
npm run build      # compile to dist/
npm start          # run the compiled server
```

The server listens on **http://localhost:3000** (override with `PORT`, e.g.
`PORT=8080 npm start`).

## API

### `POST /file-upload`

Accepts an MP3 file as a `multipart/form-data` upload and responds with a JSON
object containing the frame count as a number, e.g. `{ "frameCount": 1234 }`.

### `GET /health`

Liveness probe — returns `{ "status": "ok" }`.

## Example

With the server running (`npm run dev`), upload a file with `curl`:

```bash
curl -F "file=@/path/to/track.mp3;type=audio/mpeg" \
  http://localhost:3000/file-upload
# => {"frameCount":1234}
```

## Testing

```bash
npm test                # run the full Jest suite
npm test -- --coverage  # with a coverage report
```

The suite covers header decoding, the streaming frame counter and the
`/file-upload` endpoint end-to-end.
