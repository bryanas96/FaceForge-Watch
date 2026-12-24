import express, { type Express } from "express";
import { existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

// Behind a reverse proxy, client IPs (used by the /api/compile rate limit)
// come from X-Forwarded-For. Set TRUST_PROXY to the number of proxy hops,
// e.g. 1; unset, the direct peer address is used, which is correct locally.
const trustProxy = process.env["TRUST_PROXY"];
if (trustProxy) {
  const hops = Number(trustProxy);
  app.set("trust proxy", Number.isInteger(hops) ? hops : trustProxy);
}

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
// Layouts can carry a background picture (base64 PNG, see BackgroundImageSchema)
app.use(express.json({ limit: "4mb" }));
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

// Outside Replit there is no router in front of the app, so the API server
// also serves the built editor (artifacts/faceforge/dist/public) when present.
// STATIC_DIR overrides the location.
const staticDir =
  process.env["STATIC_DIR"] ??
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../faceforge/dist/public");

if (existsSync(path.join(staticDir, "index.html"))) {
  app.use(express.static(staticDir));
  // Client-side routes fall back to the SPA entry point
  app.get("/{*splat}", (_req, res) => {
    res.sendFile(path.join(staticDir, "index.html"));
  });
  logger.info({ staticDir }, "Serving editor");
}

export default app;
