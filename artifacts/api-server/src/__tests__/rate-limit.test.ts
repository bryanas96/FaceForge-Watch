// Unit tests for the request guard used on POST /api/compile.

import { test, describe, after } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express from "express";
import { createRequestGuard, envCount, type RequestGuardOptions } from "../lib/rate-limit.js";

const servers: Server[] = [];
after(() => servers.forEach((s) => s.close()));

/** A tiny app with the guard in front of a handler; `wait` holds requests open */
async function serve(opts: RequestGuardOptions & { wait?: Promise<void> }) {
  const guard = createRequestGuard(opts);
  const app = express();
  app.post("/work", guard, async (_req, res) => {
    if (opts.wait) await opts.wait;
    res.json({ ok: true });
  });
  const server = app.listen(0, "127.0.0.1");
  servers.push(server);
  await new Promise<void>((r) => server.once("listening", () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/work`;
  const post = (headers: Record<string, string> = {}) => fetch(url, { method: "POST", headers });
  return { guard, post };
}

describe("per-client limit", () => {
  test("allows the quota, then answers 429 with Retry-After", async () => {
    let t = 1_000_000;
    const { post } = await serve({ perWindow: 3, windowMs: 60_000, maxConcurrent: 0, now: () => t });
    for (let i = 0; i < 3; i++) assert.equal((await post()).status, 200);
    t += 20_000;
    const res = await post();
    assert.equal(res.status, 429);
    assert.equal(res.headers.get("retry-after"), "40"); // oldest request leaves the window in 40 s
    const body = (await res.json()) as { error: string; details: { retryAfterSeconds: number } };
    assert.match(body.error, /Try again in 40 s/);
    assert.equal(body.details.retryAfterSeconds, 40);
  });

  test("the window slides: old requests stop counting", async () => {
    let t = 0;
    const { post } = await serve({ perWindow: 2, windowMs: 60_000, maxConcurrent: 0, now: () => t });
    assert.equal((await post()).status, 200);
    t = 30_000;
    assert.equal((await post()).status, 200);
    assert.equal((await post()).status, 429);
    t = 60_001; // the first request is now out of the window
    assert.equal((await post()).status, 200);
    assert.equal((await post()).status, 429);
  });

  test("clients are counted separately", async () => {
    const { post } = await serve({
      perWindow: 1,
      windowMs: 60_000,
      maxConcurrent: 0,
      keyOf: (req) => String(req.headers["x-client"]),
    });
    assert.equal((await post({ "x-client": "a" })).status, 200);
    assert.equal((await post({ "x-client": "b" })).status, 200);
    assert.equal((await post({ "x-client": "a" })).status, 429);
  });

  test("0 disables the limit", async () => {
    const { post } = await serve({ perWindow: 0, windowMs: 60_000, maxConcurrent: 0 });
    for (let i = 0; i < 20; i++) assert.equal((await post()).status, 200);
  });
});

describe("concurrency limit", () => {
  test("turns requests away while the slots are busy, and frees them after", async () => {
    let release!: () => void;
    const wait = new Promise<void>((r) => (release = r));
    const { guard, post } = await serve({ perWindow: 0, windowMs: 60_000, maxConcurrent: 2, wait });

    const first = post();
    const second = post();
    while (guard.active() < 2) await new Promise((r) => setTimeout(r, 5));

    const busy = await post();
    assert.equal(busy.status, 429);
    assert.equal(busy.headers.get("retry-after"), "5");
    assert.match(((await busy.json()) as { error: string }).error, /busy/);

    release();
    assert.equal((await first).status, 200);
    assert.equal((await second).status, 200);
    while (guard.active() > 0) await new Promise((r) => setTimeout(r, 5));
    assert.equal((await post()).status, 200);
  });

  test("a request turned away as busy does not use the client's quota", async () => {
    let release!: () => void;
    const wait = new Promise<void>((r) => (release = r));
    const { guard, post } = await serve({
      perWindow: 2,
      windowMs: 60_000,
      maxConcurrent: 1,
      wait,
      keyOf: (req) => String(req.headers["x-client"]),
    });
    const running = post({ "x-client": "a" });
    while (guard.active() < 1) await new Promise((r) => setTimeout(r, 5));
    assert.equal((await post({ "x-client": "b" })).status, 429); // busy
    release();
    await running;
    while (guard.active() > 0) await new Promise((r) => setTimeout(r, 5));
    // b still has its full quota of 2
    assert.equal((await post({ "x-client": "b" })).status, 200);
    assert.equal((await post({ "x-client": "b" })).status, 200);
  });
});

describe("envCount", () => {
  test("reads non-negative integers and falls back otherwise", () => {
    const name = "FACEFORGE_TEST_COUNT";
    for (const [raw, expected] of [["7", 7], ["0", 0], ["", 3], ["-1", 3], ["2.5", 3], ["abc", 3]] as const) {
      process.env[name] = raw;
      assert.equal(envCount(name, 3), expected, `"${raw}"`);
    }
    delete process.env[name];
    assert.equal(envCount(name, 3), 3);
  });
});
