// Optional: compiles generated projects with the real Connect IQ compiler.
// Slow (a JVM per project), so it runs only with FACEFORGE_SDK_TESTS=1 and an
// installed SDK and key (see README, "Running on Windows").
//
//   FACEFORGE_SDK_TESTS=1 pnpm --filter @workspace/api-server test

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, mkdir, writeFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { LayoutConfigSchema, type DeviceId } from "@workspace/api-zod";
import { DEVICE_MAP, generateProjectFiles } from "../routes/generate.js";
import { KEY_PATH, isSdkAvailable, monkeycCommand } from "../lib/sdk.js";
import { fixture, forDevice } from "./helpers.js";

const run = process.env.FACEFORGE_SDK_TESTS === "1";
const skip = !run ? "set FACEFORGE_SDK_TESTS=1 to compile with the SDK" : !isSdkAvailable() ? "Connect IQ SDK not found" : false;

// One MIP and one AMOLED watch; the stress layout covers every field type
const CASES: [string, DeviceId][] = [
  ["triweek", "forerunner255m"],
  ["bgimage", "forerunner255m"],
  ["bgimage", "venu3"],
  ["stress", "forerunner255m"],
  ["stress", "epix2"],
];

describe("monkeyc compiles generated projects", { skip, concurrency: 2 }, () => {
  for (const [name, device] of CASES) {
    test(`${name} on ${device}`, { timeout: 180_000 }, async () => {
      const config = LayoutConfigSchema.parse(forDevice(fixture(name), device));
      const dir = await mkdtemp(join(tmpdir(), "faceforge-test-"));
      try {
        for (const [rel, data] of Object.entries(generateProjectFiles(config))) {
          await mkdir(dirname(join(dir, rel)), { recursive: true });
          await writeFile(join(dir, rel), data);
        }
        const prg = join(dir, "out.prg");
        const cmd = monkeycCommand(["-f", join(dir, "monkey.jungle"), "-o", prg, "-d", DEVICE_MAP[device], "-y", KEY_PATH, "-w"]);
        await promisify(execFile)(cmd.file, cmd.args, {
          windowsVerbatimArguments: cmd.windowsVerbatimArguments,
          timeout: 170_000,
          maxBuffer: 16 * 1024 * 1024,
        }).catch((e: { stdout?: string; stderr?: string }) => {
          assert.fail(`monkeyc failed:\n${(e.stdout ?? "") + (e.stderr ?? "")}`.slice(0, 4000));
        });
        assert.ok((await stat(prg)).size > 1000);
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    });
  }
});
