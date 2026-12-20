import app from "./app";
import { logger } from "./lib/logger";

const rawPort = process.env["PORT"] ?? "8080";

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// Replit (and containers) need every interface; on a personal machine only
// localhost, since /api/compile runs the Java compiler. HOST overrides.
const host =
  process.env["HOST"] ?? (process.env["REPL_ID"] !== undefined ? "0.0.0.0" : "127.0.0.1");

app.listen(port, host, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port, host }, `Server listening on http://localhost:${port}`);
});
