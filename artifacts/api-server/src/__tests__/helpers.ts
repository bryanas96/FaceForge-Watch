// Shared test helpers: fixture layouts and device retargeting.
//
// The fixtures are layouts validated against the real Connect IQ SDK (every
// preset, a stress layout with every field type twice, odd-but-legal strings,
// and a background image), all made for the Forerunner 255 Music (260 px).

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEVICE_SPECS, type DeviceId, type LayoutConfig } from "@workspace/api-zod";

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "fixtures");

export const FIXTURE_NAMES = readdirSync(FIXTURES)
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.slice(0, -5))
  .sort();

export function fixture(name: string): LayoutConfig {
  return JSON.parse(readFileSync(join(FIXTURES, `${name}.json`), "utf8")) as LayoutConfig;
}

export const DEVICE_IDS = Object.keys(DEVICE_SPECS) as DeviceId[];

/**
 * The layout on another watch, positions and font sizes scaled to its screen
 * (like the editor's device switch). The background image PNG is kept as is,
 * so on a different screen size the generator has to ask for a rescale.
 */
export function forDevice(config: LayoutConfig, id: DeviceId): LayoutConfig {
  const spec = DEVICE_SPECS[id];
  const k = spec.width / config.device.width;
  const out = structuredClone(config);
  out.device = { id, shape: spec.shape, width: spec.width, height: spec.height };
  for (const f of out.fields) {
    f.x = Math.round(f.x * k);
    f.y = Math.round(f.y * k);
    if (f.width) f.width = Math.round(f.width * k);
    if (f.height) f.height = Math.round(f.height * k);
    f.style.fontSize = Math.max(4, Math.round(f.style.fontSize * k));
  }
  return out;
}

export const text = (bytes: Uint8Array | undefined) => new TextDecoder().decode(bytes);
