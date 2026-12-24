// HTTP tests against the real Express app: /api/generate and the limit in
// front of /api/compile. The compile requests here carry invalid layouts, so
// monkeyc never runs (400, or 503 without the SDK) and the test needs no SDK.

import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { unzipSync } from "fflate";
import { fixture } from "./helpers.js";

// Read when the app is imported (node --test runs each file in its own process)
process.env.NODE_ENV = "production"; // plain JSON logs, no pino-pretty worker
process.env.LOG_LEVEL = "silent";
process.env.COMPILE_RATE_LIMIT = "3";
process.env.STATIC_DIR = "/nonexistent"; // API only

let server: Server;
let base = "";

before(async () => {
  const { default: app } = await import("../app.js");
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", () => r()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(() => server?.close());

const postJson = (path: string, body: unknown) =>
  fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

describe("POST /api/generate", () => {
  test("returns the project as a zip", async () => {
    const res = await postJson("/generate", fixture("bgimage"));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "application/zip");
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    assert.ok(files["manifest.xml"]);
    assert.ok(files["source/WatchFace.mc"]);
    assert.ok(files["resources/drawables/background_image.png"]);
  });

  test("accepts { layout } as well as the bare layout", async () => {
    const res = await postJson("/generate", { layout: fixture("minimalist") });
    assert.equal(res.status, 200);
  });

  test("rejects an invalid layout with the failing paths", async () => {
    const bad = fixture("triweek") as any;
    bad.fields[0].style.color = "red";
    const res = await postJson("/generate", bad);
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: string; details: Record<string, string> };
    assert.equal(body.error, "Invalid layout configuration");
    assert.ok(Object.keys(body.details).some((k) => k.startsWith("fields.0.style.color")));
  });

  test("accepts layouts with a large background image (JSON limit is 4 MB)", async () => {
    const res = await postJson("/generate", { layout: fixture("triweek"), padding: "x".repeat(1_000_000) });
    assert.equal(res.status, 200);
  });

  test("rejects bodies over 4 MB", async () => {
    const res = await postJson("/generate", { padding: "x".repeat(4_300_000) });
    assert.equal(res.status, 413);
  });
});

describe("POST /api/compile limit", () => {
  test("the 4th request in a minute gets 429 with Retry-After", async () => {
    for (let i = 0; i < 3; i++) {
      const res = await postJson("/compile", { not: "a layout" });
      assert.ok([400, 503].includes(res.status), `request ${i + 1}: ${res.status}`);
    }
    const limited = await postJson("/compile", { not: "a layout" });
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get("retry-after")) > 0);
    const body = (await limited.json()) as { error: string };
    assert.match(body.error, /Too many compile requests/);
  });

  test("/api/generate is not limited", async () => {
    for (let i = 0; i < 5; i++) assert.equal((await postJson("/generate", fixture("minimalist"))).status, 200);
  });
});
