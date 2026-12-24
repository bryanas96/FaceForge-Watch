// ── Field icons ──────────────────────────────────────────────────────────────
// Icons drawn next to a field's value when showIcon is on (sport metrics for
// swim/bike/run use the stacked SPORT_ICONS instead). The editor renders these
// shapes as inline SVG and the generator exports the same shapes as SVG
// drawables, so the watch shows the preview's icons.
//
// Artwork from Lucide (https://lucide.dev), ISC License,
// Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part
// of Feather (MIT). All other copyright (c) for Lucide are held by Lucide
// Contributors 2022. Rectangles and lines were converted to paths (the Connect
// IQ resource compiler is proven on path and circle). The stairs are FaceForge's.
// Generated from lucide-react 0.545.0; 24×24 viewBox, stroked.

import type { IconShape } from "./garminDevices";

export const FIELD_ICON_SHAPES: Record<string, IconShape[]> = {
  // lucide "clock"
  TIME: [
    { kind: "path", d: "M12 6v6l4 2" },
    { kind: "circle", cx: 12, cy: 12, r: 10 },
  ],
  // lucide "calendar"
  DATE: [
    { kind: "path", d: "M8 2v4" },
    { kind: "path", d: "M16 2v4" },
    { kind: "path", d: "M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2Z" },
    { kind: "path", d: "M3 10h18" },
  ],
  // lucide "heart"
  HEART_RATE: [
    { kind: "path", d: "M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5" },
  ],
  // lucide "footprints"
  STEPS: [
    { kind: "path", d: "M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z" },
    { kind: "path", d: "M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z" },
    { kind: "path", d: "M16 17h4" },
    { kind: "path", d: "M4 13h4" },
  ],
  // lucide "flame"
  CALORIES: [
    { kind: "path", d: "M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4" },
  ],
  // lucide "battery-medium"
  BATTERY: [
    { kind: "path", d: "M10 14v-4" },
    { kind: "path", d: "M22 14v-4" },
    { kind: "path", d: "M6 14v-4" },
    { kind: "path", d: "M4 6h12a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-8a2 2 0 0 1 2 -2Z" },
  ],
  // lucide "battery-charging"
  BODY_BATTERY: [
    { kind: "path", d: "m11 7-3 5h4l-3 5" },
    { kind: "path", d: "M14.856 6H16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.935" },
    { kind: "path", d: "M22 14v-4" },
    { kind: "path", d: "M5.14 18H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2.936" },
  ],
  // lucide "route"
  WEEKLY_DISTANCE: [
    { kind: "circle", cx: 6, cy: 19, r: 3 },
    { kind: "path", d: "M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" },
    { kind: "circle", cx: 18, cy: 5, r: 3 },
  ],
  // lucide "timer"
  WEEKLY_DURATION: [
    { kind: "path", d: "M10 2L14 2" },
    { kind: "path", d: "M12 14L15 11" },
    { kind: "circle", cx: 12, cy: 14, r: 8 },
  ],
  // lucide "target"
  WEEKLY_GOAL: [
    { kind: "circle", cx: 12, cy: 12, r: 10 },
    { kind: "circle", cx: 12, cy: 12, r: 6 },
    { kind: "circle", cx: 12, cy: 12, r: 2 },
  ],
  // lucide "cloud-sun"
  WEATHER: [
    { kind: "path", d: "M12 2v2" },
    { kind: "path", d: "m4.93 4.93 1.41 1.41" },
    { kind: "path", d: "M20 12h2" },
    { kind: "path", d: "m19.07 4.93-1.41 1.41" },
    { kind: "path", d: "M15.947 12.65a4 4 0 0 0-5.925-4.128" },
    { kind: "path", d: "M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z" },
  ],
  // lucide "sunrise"
  SUNRISE: [
    { kind: "path", d: "M12 2v8" },
    { kind: "path", d: "m4.93 10.93 1.41 1.41" },
    { kind: "path", d: "M2 18h2" },
    { kind: "path", d: "M20 18h2" },
    { kind: "path", d: "m19.07 10.93-1.41 1.41" },
    { kind: "path", d: "M22 22H2" },
    { kind: "path", d: "m8 6 4-4 4 4" },
    { kind: "path", d: "M16 18a4 4 0 0 0-8 0" },
  ],
  // lucide "hourglass"
  RECOVERY_TIME: [
    { kind: "path", d: "M5 22h14" },
    { kind: "path", d: "M5 2h14" },
    { kind: "path", d: "M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22" },
    { kind: "path", d: "M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2" },
  ],
  // lucide "gauge"
  "VO2MAX": [
    { kind: "path", d: "m12 14 4-4" },
    { kind: "path", d: "M3.34 19a10 10 0 1 1 17.32 0" },
  ],
  // lucide "dumbbell"
  TRAINING_LOAD: [
    { kind: "path", d: "M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z" },
    { kind: "path", d: "m2.5 21.5 1.4-1.4" },
    { kind: "path", d: "m20.1 3.9 1.4-1.4" },
    { kind: "path", d: "M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z" },
    { kind: "path", d: "m9.6 14.4 4.8-4.8" },
  ],
  // lucide "trending-up"
  TRAINING_STATUS: [
    { kind: "path", d: "M16 7h6v6" },
    { kind: "path", d: "m22 7-8.5 8.5-5-5L2 17" },
  ],
  // lucide "heart-pulse"
  HRV: [
    { kind: "path", d: "M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5" },
    { kind: "path", d: "M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27" },
  ],
  // lucide "droplet"
  "SPO2": [
    { kind: "path", d: "M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z" },
  ],
  // lucide "activity"
  STRESS: [
    { kind: "path", d: "M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2" },
  ],
  // lucide "flag"
  COUNTDOWN: [
    { kind: "path", d: "M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528" },
  ],
  // lucide "zap"
  INTENSITY_MINUTES: [
    { kind: "path", d: "M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" },
  ],
  // lucide "alarm-clock"
  ALARM: [
    { kind: "circle", cx: 12, cy: 13, r: 8 },
    { kind: "path", d: "M12 9v4l2 2" },
    { kind: "path", d: "M5 3 2 6" },
    { kind: "path", d: "m22 6-3-3" },
    { kind: "path", d: "M6.38 18.7 4 21" },
    { kind: "path", d: "M17.64 18.67 20 21" },
  ],
  // lucide "thermometer"
  TEMPERATURE: [
    { kind: "path", d: "M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z" },
  ],
  // lucide "sun"
  UV_INDEX: [
    { kind: "circle", cx: 12, cy: 12, r: 4 },
    { kind: "path", d: "M12 2v2" },
    { kind: "path", d: "M12 20v2" },
    { kind: "path", d: "m4.93 4.93 1.41 1.41" },
    { kind: "path", d: "m17.66 17.66 1.41 1.41" },
    { kind: "path", d: "M2 12h2" },
    { kind: "path", d: "M20 12h2" },
    { kind: "path", d: "m6.34 17.66-1.41 1.41" },
    { kind: "path", d: "m19.07 4.93-1.41 1.41" },
  ],
  // lucide "droplets"
  HUMIDITY: [
    { kind: "path", d: "M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z" },
    { kind: "path", d: "M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97" },
  ],
  // lucide "bell"
  NOTIFICATIONS: [
    { kind: "path", d: "M10.268 21a2 2 0 0 0 3.464 0" },
    { kind: "path", d: "M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" },
  ],
  // lucide "bluetooth"
  BLUETOOTH: [
    { kind: "path", d: "m7 7 10 10-5 5V2l5 5L7 17" },
  ],
  // lucide "moon"
  DO_NOT_DISTURB: [
    { kind: "path", d: "M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" },
  ],
  // lucide "bed"
  SLEEP_SCORE: [
    { kind: "path", d: "M2 4v16" },
    { kind: "path", d: "M2 8h18a2 2 0 0 1 2 2v10" },
    { kind: "path", d: "M2 17h20" },
    { kind: "path", d: "M6 8v9" },
  ],
  // lucide "wind"
  RESPIRATION_RATE: [
    { kind: "path", d: "M12.8 19.6A2 2 0 1 0 14 16H2" },
    { kind: "path", d: "M17.5 8a2.5 2.5 0 1 1 2 4H2" },
    { kind: "path", d: "M9.8 4.4A2 2 0 1 1 11 8H2" },
  ],
  // lucide "mountain"
  "hike": [
    { kind: "path", d: "m8 3 4 8 5-5 5 15H2L8 3z" },
  ],
  // lucide "mountain-snow"
  "ski": [
    { kind: "path", d: "m8 3 4 8 5-5 5 15H2L8 3z" },
    { kind: "path", d: "M4.14 15.08c2.62-1.57 5.24-1.43 7.86.42 2.74 1.94 5.49 2 8.23.19" },
  ],
  // FaceForge: stairs
  FLOORS: [
    { kind: "path", d: "M3 20h5v-5h5v-5h5V5h3" },
  ],
};

/** Icons drawn filled as well as stroked (solid reads better at small sizes). */
export const FILLED_FIELD_ICONS: ReadonlySet<string> = new Set(["HEART_RATE", "DO_NOT_DISTURB"]);

/**
 * Thicker than Lucide's 2: at 16–24 px on a 260 px MIP screen a 2-unit stroke
 * is barely more than one pixel.
 */
export const FIELD_ICON_STROKE = 2.5;

/**
 * Key into FIELD_ICON_SHAPES of the icon drawn beside this field's value, or
 * undefined. Weekly metrics of hike/ski use that sport's icon; swim/bike/run
 * are drawn by the sport stack (SPORT_ICONS) and get none here.
 */
export function fieldIconKey(field: { type: string; showIcon?: boolean; sport?: string }): string | undefined {
  if (!field.showIcon) return undefined;
  const sport = field.sport;
  if (sport === "swim" || sport === "bike" || sport === "run") return undefined;
  if ((sport === "hike" || sport === "ski") && field.type.startsWith("WEEKLY_")) return sport;
  return FIELD_ICON_SHAPES[field.type] ? field.type : undefined;
}

/**
 * An icon beside a value: square, a bit smaller than the font's line height,
 * vertically centred on the text, separated by `gap`. Same numbers in the
 * editor and on the watch.
 */
export function inlineIconMetrics(textHeight: number): { size: number; gap: number } {
  return {
    size: Math.max(10, Math.round(textHeight * 0.75)),
    gap: Math.max(2, Math.round(textHeight * 0.12)),
  };
}

/** The icon as a standalone SVG document, in one colour. */
export function fieldIconSvg(key: string, color: string, size: number): string {
  const c = /^#[0-9a-f]{6}$/i.test(color) ? color : "#FFFFFF";
  const filled = FILLED_FIELD_ICONS.has(key);
  const paint = filled ? `fill="${c}" stroke="${c}"` : `fill="none" stroke="${c}"`;
  const shapes = (FIELD_ICON_SHAPES[key] ?? [])
    .map((s) =>
      s.kind === "circle"
        ? `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" ${paint}/>`
        : `<path d="${s.d}" ${paint}/>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" stroke-width="${FIELD_ICON_STROKE}" stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>`;
}
