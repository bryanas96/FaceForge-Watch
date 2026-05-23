import { Router, type IRouter } from "express";
import { isSdkAvailable } from "../lib/sdk.js";

const router: IRouter = Router();

function healthPayload() {
  return {
    status: "ok",
    sdk: isSdkAvailable() ? "available" : "unavailable",
  };
}

router.get("/healthz", (_req, res) => {
  res.json(healthPayload());
});

router.get("/health", (_req, res) => {
  res.json(healthPayload());
});

export default router;
