// compile.ts — POST /api/compile
// Runs the Garmin Connect IQ SDK compiler (monkeyc) server-side and returns
// a ready-to-sideload .prg binary file.
//
// Prerequisites:
//   1. Run scripts/setup-connectiq-sdk.sh to install the SDK and generate a developer key.
//   2. Set CONNECTIQ_SDK_PATH and CONNECTIQ_KEY_PATH environment variables (or use defaults).
//
// Sideloading the .prg:
//   Connect your watch via USB, open Garmin Express, and use "Load Apps" to install the .prg.

import { Router, type IRouter, type Request, type Response } from "express";
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdtemp, writeFile, readFile, rm, mkdir } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import { randomUUID } from "crypto";
import { LayoutConfigSchema } from "../lib/layoutConfig.js";
import {
  DEVICE_MAP,
  generateWatchFaceMc,
  generateManifest,
  generateLayoutXml,
  generateStringsXml,
} from "./generate.js";
import { MONKEYC_BIN, KEY_PATH, isSdkAvailable } from "../lib/sdk.js";

const router: IRouter = Router();
const execFileAsync = promisify(execFile);

const COMPILE_TIMEOUT_MS = 60_000;

router.post("/compile", async (req: Request, res: Response) => {
  // Check SDK availability first — fail fast with a clear 503
  if (!isSdkAvailable()) {
    res.status(503).json({
      error: "Garmin Connect IQ SDK is not installed on this server.",
      stderr: "",
      details: {
        hint: "Run scripts/setup-connectiq-sdk.sh to install the SDK, then set CONNECTIQ_SDK_PATH and CONNECTIQ_KEY_PATH environment variables.",
        monkeycPath: MONKEYC_BIN,
      },
    });
    return;
  }

  // Validate LayoutConfig
  const parseResult = LayoutConfigSchema.safeParse(req.body.layout ?? req.body);
  if (!parseResult.success) {
    const details: Record<string, string> = {};
    parseResult.error.issues.forEach((issue) => {
      const path = issue.path.join(".");
      details[path] = issue.message;
    });
    res.status(400).json({ error: "Invalid layout configuration", details });
    return;
  }

  const config = parseResult.data;
  const deviceProductId = DEVICE_MAP[config.device.id] ?? config.device.id;
  const safeName = config.meta.name.replace(/[^a-z0-9_\-]/gi, "_").toLowerCase();

  // Create isolated temp directory for this compilation
  const tmpDir = await mkdtemp(join(tmpdir(), `faceforge-compile-`));

  try {
    // Set up directory structure matching Connect IQ project layout
    const sourceDir = join(tmpDir, "source");
    const resourcesDir = join(tmpDir, "resources");
    const layoutsDir = join(resourcesDir, "layouts");
    const stringsDir = join(resourcesDir, "strings");

    await Promise.all([
      mkdir(sourceDir, { recursive: true }),
      mkdir(layoutsDir, { recursive: true }),
      mkdir(stringsDir, { recursive: true }),
    ]);

    // Write all four generated source files
    await Promise.all([
      writeFile(join(sourceDir, "WatchFace.mc"), generateWatchFaceMc(config), "utf8"),
      writeFile(join(tmpDir, "manifest.xml"), generateManifest(config), "utf8"),
      writeFile(join(layoutsDir, "layout.xml"), generateLayoutXml(config), "utf8"),
      writeFile(join(stringsDir, "strings.xml"), generateStringsXml(config), "utf8"),
    ]);

    const outputPrg = join(tmpDir, `${safeName}_watchface.prg`);

    // Run monkeyc:
    //   -m  manifest.xml
    //   -z  resources/  (resources directory)
    //   -o  output.prg
    //   --device  <device-product-id>
    //   -y  developer_key.pem  (private signing key)
    //   -w  (enable warnings; non-fatal)
    //   <source files...>
    const args = [
      "-m", join(tmpDir, "manifest.xml"),
      "-z", resourcesDir,
      "-o", outputPrg,
      "--device", deviceProductId,
      "-y", KEY_PATH,
      "-w",
      join(sourceDir, "WatchFace.mc"),
    ];

    await execFileAsync(MONKEYC_BIN, args, {
      timeout: COMPILE_TIMEOUT_MS,
      env: {
        ...process.env,
        // Ensure JAVA_HOME is forwarded if set
        JAVA_HOME: process.env.JAVA_HOME ?? "",
      },
    });

    // Read and stream the compiled .prg back to the client
    const prgBuffer = await readFile(outputPrg);

    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeName}_watchface.prg"`
    );
    res.setHeader("Content-Length", prgBuffer.length);
    res.send(prgBuffer);
  } catch (err: unknown) {
    const execErr = err as { stderr?: string; stdout?: string; code?: number; message?: string };
    const stderr = execErr.stderr ?? "";
    const message = execErr.message ?? "Compilation failed";

    // Distinguish timeout from actual compiler errors
    const isTimeout = message.includes("timed out") || message.includes("ETIMEDOUT");

    res.status(500).json({
      error: isTimeout
        ? `Compilation timed out after ${COMPILE_TIMEOUT_MS / 1000}s`
        : "Compilation failed — check stderr for details",
      stderr: stderr.slice(0, 4000), // truncate very long output
      details: {
        device: deviceProductId,
        exitCode: execErr.code ?? null,
      },
    });
  } finally {
    // Always clean up temp files, even on error
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
});

export default router;
