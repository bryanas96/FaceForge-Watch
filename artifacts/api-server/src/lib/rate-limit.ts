// rate-limit.ts — guards for expensive endpoints (POST /api/compile).
//
// Each compile starts monkeyc, a JVM that takes seconds and hundreds of MB,
// so two limits apply:
//   - per client: at most `perWindow` requests in a sliding `windowMs`
//   - server-wide: at most `maxConcurrent` requests running at once
// Both answer 429 with a Retry-After header. State is in memory, which fits
// the single-process server; no dependency needed.

import type { NextFunction, Request, RequestHandler, Response } from "express";

export interface RequestGuardOptions {
  /** Requests allowed per client within `windowMs` (0 disables the check) */
  perWindow: number;
  windowMs: number;
  /** Requests allowed to run at the same time (0 disables the check) */
  maxConcurrent: number;
  /** Clock, for tests */
  now?: () => number;
  /** Client key, by default the request IP (see TRUST_PROXY in app.ts) */
  keyOf?: (req: Request) => string;
}

export interface RequestGuard extends RequestHandler {
  /** Requests currently running */
  active(): number;
  /** Forget all clients (tests) */
  reset(): void;
}

function tooMany(res: Response, retryAfterSec: number, error: string) {
  res.setHeader("Retry-After", String(retryAfterSec));
  res.status(429).json({ error, details: { retryAfterSeconds: retryAfterSec } });
}

export function createRequestGuard(opts: RequestGuardOptions): RequestGuard {
  const now = opts.now ?? Date.now;
  const keyOf = opts.keyOf ?? ((req: Request) => req.ip ?? req.socket.remoteAddress ?? "unknown");
  // client -> start times of its requests inside the window, oldest first
  const hits = new Map<string, number[]>();
  let running = 0;

  const prune = (t: number) => {
    for (const [key, times] of hits) {
      while (times.length > 0 && times[0] <= t - opts.windowMs) times.shift();
      if (times.length === 0) hits.delete(key);
    }
  };

  const guard = ((req: Request, res: Response, next: NextFunction) => {
    const t = now();
    prune(t);

    const key = keyOf(req);
    const times = hits.get(key) ?? [];
    if (opts.perWindow > 0 && times.length >= opts.perWindow) {
      const retry = Math.max(1, Math.ceil((times[0] + opts.windowMs - t) / 1000));
      tooMany(res, retry, `Too many compile requests. Try again in ${retry} s.`);
      return;
    }
    // A request turned away because the server is busy does not count
    // against the client's allowance
    if (opts.maxConcurrent > 0 && running >= opts.maxConcurrent) {
      tooMany(res, 5, "The compiler is busy with other watch faces. Try again in a few seconds.");
      return;
    }
    if (opts.perWindow > 0) {
      times.push(t);
      hits.set(key, times);
    }

    if (opts.maxConcurrent > 0) {
      running++;
      let released = false;
      const release = () => {
        if (!released) {
          released = true;
          running--;
        }
      };
      // "finish" when the response is sent, "close" if the client goes away
      res.on("finish", release);
      res.on("close", release);
    }

    next();
  }) as RequestGuard;

  guard.active = () => running;
  guard.reset = () => {
    hits.clear();
  };
  return guard;
}

/** Non-negative integer from the environment, or the default */
export function envCount(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}
