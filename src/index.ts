/** HTTP server entry point. Starts the app on PORT (default 3000). */

import { createApp } from "./app";

const port = Number(process.env.PORT) || 3000;
const server = createApp().listen(port);

// Stop accepting connections and let in-flight requests finish before exiting.
const shutdown = (): void => {
  server.close(() => process.exit(0));
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
