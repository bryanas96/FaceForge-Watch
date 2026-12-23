// Garmin device specs shared by the editor (canvas preview) and the
// Connect IQ code generator, so what the editor shows is what the watch draws.
//
// Screen sizes and font heights were measured in the Connect IQ SDK 9.2
// simulator with dc.getFontHeight() on each device (2026-12-20). Built-in
// fonts differ a lot between devices (FONT_NUMBER_HOT is 89 px on the
// Forerunner 255 Music but 169 px on the Venu 3), so a field's font must be
// resolved per device.

import type { DeviceId } from "./layoutConfig";

export const GARMIN_FONTS = [
  "XTINY",
  "TINY",
  "SMALL",
  "MEDIUM",
  "LARGE",
  "NUMBER_MILD",
  "NUMBER_MEDIUM",
  "NUMBER_HOT",
  "NUMBER_THAI_HOT",
] as const;

export type GarminFont = (typeof GARMIN_FONTS)[number];

// FONT_NUMBER_* only contain digits and a few separators (":" "." "-"):
// they cannot draw letters, "%" or unit suffixes.
export const NUMBER_FONTS: ReadonlySet<GarminFont> = new Set([
  "NUMBER_MILD",
  "NUMBER_MEDIUM",
  "NUMBER_HOT",
  "NUMBER_THAI_HOT",
]);

export interface DeviceSpec {
  label: string;
  /** Connect IQ product id (monkeyc --device / manifest) */
  productId: string;
  shape: "round" | "square";
  /** "mip": 64-colour reflective screen; "amoled": full colour, burn-in limits when always on */
  panel: "mip" | "amoled";
  width: number;
  height: number;
  /** Line height in px of each built-in font, as reported by dc.getFontHeight() */
  fontHeights: Record<GarminFont, number>;
}

function heights(...h: number[]): Record<GarminFont, number> {
  return Object.fromEntries(GARMIN_FONTS.map((f, i) => [f, h[i]])) as Record<GarminFont, number>;
}

export const DEVICE_SPECS: Record<DeviceId, DeviceSpec> = {
  forerunner165: {
    label: "Forerunner 165", productId: "fr165", shape: "round", panel: "amoled", width: 390, height: 390,
    fontHeights: heights(30, 35, 45, 53, 61, 88, 109, 132, 152),
  },
  forerunner255m: {
    label: "Forerunner 255 Music", productId: "fr255m", shape: "round", panel: "mip", width: 260, height: 260,
    fontHeights: heights(19, 29, 32, 37, 40, 45, 53, 89, 102),
  },
  forerunner265: {
    label: "Forerunner 265", productId: "fr265", shape: "round", panel: "amoled", width: 416, height: 416,
    fontHeights: heights(34, 43, 50, 58, 67, 95, 117, 140, 162),
  },
  forerunner965: {
    label: "Forerunner 965", productId: "fr965", shape: "round", panel: "amoled", width: 454, height: 454,
    fontHeights: heights(37, 47, 53, 61, 71, 103, 128, 152, 176),
  },
  fenix7: {
    label: "Fenix 7", productId: "fenix7", shape: "round", panel: "mip", width: 260, height: 260,
    fontHeights: heights(19, 29, 32, 37, 40, 60, 73, 100, 114),
  },
  fenix7s: {
    label: "Fenix 7S", productId: "fenix7s", shape: "round", panel: "mip", width: 240, height: 240,
    fontHeights: heights(19, 26, 29, 34, 37, 55, 67, 92, 105),
  },
  epix2: {
    label: "Epix Gen 2", productId: "epix2", shape: "round", panel: "amoled", width: 416, height: 416,
    fontHeights: heights(31, 42, 47, 55, 59, 88, 109, 147, 167),
  },
  venu3: {
    label: "Venu 3", productId: "venu3", shape: "round", panel: "amoled", width: 454, height: 454,
    fontHeights: heights(35, 45, 50, 58, 67, 89, 116, 169, 197),
  },
  vivoactive5: {
    label: "Vivoactive 5", productId: "vivoactive5", shape: "round", panel: "amoled", width: 390, height: 390,
    fontHeights: heights(32, 41, 48, 54, 63, 74, 99, 144, 169),
  },
};

// A Garmin font of line height H draws digits about as tall as a CSS font of
// size 0.7 × H (measured: digit cap height ≈ 0.5 H; Roboto/Inter caps ≈ 0.71 em).
export const CSS_SIZE_PER_FONT_HEIGHT = 0.7;

export interface ResolvedFont {
  font: GarminFont;
  /** Monkey C constant, e.g. "Gfx.FONT_SMALL" */
  constant: string;
  /** Line height in device px */
  height: number;
  /** Equivalent CSS font-size in device px, for the editor preview */
  cssSize: number;
}

/**
 * Pick the built-in font closest to a field's fontSize (CSS px in device
 * coordinates) on the given device. Number fonts are only candidates when the
 * text is digits-only (e.g. a 24h time).
 */
export function resolveGarminFont(deviceId: DeviceId, fontSize: number, numericOnly: boolean): ResolvedFont {
  const spec = DEVICE_SPECS[deviceId] ?? DEVICE_SPECS.fenix7;
  const target = fontSize / CSS_SIZE_PER_FONT_HEIGHT;
  let best: GarminFont = "SMALL";
  let bestDiff = Infinity;
  for (const f of GARMIN_FONTS) {
    if (!numericOnly && NUMBER_FONTS.has(f)) continue;
    const diff = Math.abs(spec.fontHeights[f] - target);
    if (diff < bestDiff) {
      best = f;
      bestDiff = diff;
    }
  }
  const height = spec.fontHeights[best];
  return {
    font: best,
    constant: `Gfx.FONT_${best}`,
    height,
    cssSize: Math.round(height * CSS_SIZE_PER_FONT_HEIGHT * 10) / 10,
  };
}

/** Whether a field's rendered text is digits-only, so number fonts may be used. */
export function isNumericOnlyField(field: {
  type: string;
  format?: unknown;
  style: { prefix?: string; suffix?: string };
}): boolean {
  if (field.style.prefix || field.style.suffix) return false;
  return field.type === "TIME" && field.format === "24h";
}

// ── Sport icons ───────────────────────────────────────────────────────────────
// Same artwork the editor draws above weekly sport metrics; the generator
// exports it as SVG drawables so the watch shows identical icons.
// Paths are on a 24×24 viewBox, stroked (round caps/joins) unless "fill".

export type IconSport = "swim" | "bike" | "run";

export interface IconShape {
  kind: "path" | "circle";
  d?: string;
  cx?: number;
  cy?: number;
  r?: number;
  fill?: boolean;
}

export const SPORT_ICON_STROKE = 1.8;

// Stroke width per icon. The runner uses fewer, bolder strokes so the pose
// stays readable at ~28 px on a 260 px MIP screen.
export const SPORT_ICON_STROKES: Record<IconSport, number> = {
  swim: SPORT_ICON_STROKE,
  bike: SPORT_ICON_STROKE,
  run: 2.4,
};

export const SPORT_ICONS: Record<IconSport, IconShape[]> = {
  swim: [
    { kind: "circle", cx: 6.5, cy: 5.5, r: 2, fill: true },
    { kind: "path", d: "M3.5 10.5h4l2.5-2.5 3.5 3.5" },
    { kind: "path", d: "M13.5 11.5 17 9l3.5 1.5" },
    { kind: "path", d: "M3 16.5c1.6 1.1 3.2 1.1 4.8 0 1.6-1.1 3.2-1.1 4.8 0 1.6 1.1 3.2 1.1 4.8 0 1.6-1.1 3.2-1.1 4.8 0" },
    { kind: "path", d: "M3 20c1.6 1.1 3.2 1.1 4.8 0 1.6-1.1 3.2-1.1 4.8 0 1.6 1.1 3.2 1.1 4.8 0 1.6-1.1 3.2-1.1 4.8 0" },
  ],
  bike: [
    { kind: "circle", cx: 6, cy: 17, r: 3.5 },
    { kind: "circle", cx: 18, cy: 17, r: 3.5 },
    { kind: "path", d: "m6 17 4-8 4 8 4-8" },
    { kind: "path", d: "M10 9h4" },
    { kind: "path", d: "M14 9h3l1 2" },
    { kind: "path", d: "M10 9 8 6H5" },
  ],
  // Leaning runner: head, torso, bent arms and scissored legs
  run: [
    { kind: "circle", cx: 15.5, cy: 3.8, r: 2.3, fill: true },
    { kind: "path", d: "M14.3 7.6 11.4 13.2" },
    { kind: "path", d: "M13.6 9 16.6 11.4 19.6 10" },
    { kind: "path", d: "M13.6 9 10 9.8 7.6 12.4" },
    { kind: "path", d: "M11.4 13.2 15 15.4 14 20.8" },
    { kind: "path", d: "M11.4 13.2 9 17 4.6 17.8" },
  ],
};

// Geometry of a sport metric drawn as an icon stacked above its value,
// centred on (x, y) — used identically by the editor and the generator.
export function sportStackMetrics(fontSize: number, textHeight: number) {
  const iconSize = Math.max(14, Math.round(fontSize * 1.4));
  const gap = Math.max(1, Math.round(fontSize * 0.1));
  const total = iconSize + gap + textHeight;
  return {
    iconSize,
    gap,
    /** offset from the field's y to the icon's top edge */
    iconTop: -Math.round(total / 2),
    /** offset from the field's y to the text's vertical centre */
    textCenter: -Math.round(total / 2) + iconSize + gap + Math.round(textHeight / 2),
  };
}

// ── Progress indicators (progressStyle) ─────────────────────────────────
// Shared by the editor preview and the Monkey C generator so both draw the
// same shapes in the same place.

/** Field types whose progressStyle is drawn: each has a 0..1 fraction source. */
export const PROGRESS_FIELD_TYPES: ReadonlySet<string> = new Set([
  "BODY_BATTERY", // 0-100
  "STRESS", // 0-100
  "SLEEP_SCORE", // 0-100
  "INTENSITY_MINUTES", // weekly minutes / the watch's weekly goal
  "WEEKLY_DISTANCE", // weekly distance / goal (only when a goal is set)
  "WEEKLY_GOAL", // weekly metric / goal
]);

/** Fill fraction the editor preview shows in place of live data. */
export const PROGRESS_PREVIEW_FRACTION = 0.68;

/** Gap between a field's text and a progress bar drawn under it. */
const BAR_GAP = 2;

/** Offset from the field's y to the top edge of a progress bar (below the text). */
export function progressBarTop(textHeight: number): number {
  return Math.ceil(textHeight / 2) + BAR_GAP;
}

type ArcLike =
  | { shape: "arc"; startAngle: number; endAngle: number }
  | { shape: "ring" }
  | { shape: "bar" };

/**
 * Arc/ring sweep in screen degrees: 0° = 3 o'clock, positive = clockwise
 * (the SVG/CSS convention, so -90° is 12 o'clock). Progress fills clockwise
 * from `start` across `sweep` degrees. A ring is a full circle from 12 o'clock.
 */
export function progressSweep(ps: ArcLike): { start: number; sweep: number } {
  if (ps.shape === "arc") {
    let sweep = ps.endAngle - ps.startAngle;
    if (sweep <= 0) sweep += 360; // e.g. 135 → 45 means the long way round
    return { start: ps.startAngle, sweep: Math.min(360, sweep) };
  }
  return { start: -90, sweep: 360 };
}

/** Track (unfilled) and fill colours of a field's progress indicator. */
export function progressColors(field: {
  type: string;
  style: { color: string; backgroundColor?: string };
  colors?: { background: string; fill: string };
  goalColor?: string;
}): { track: string; fill: string } {
  if (field.type === "WEEKLY_GOAL" && field.colors) {
    return { track: field.colors.background, fill: field.colors.fill };
  }
  return {
    track: field.style.backgroundColor ?? "#333333",
    fill: (field.type === "WEEKLY_DISTANCE" && field.goalColor) || field.style.color,
  };
}

// ── Background image ─────────────────────────────────────────────────────────

/** Where the background picture lands on a screen, in device px. */
export interface BackgroundImageBox {
  /** Top-left corner */
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Box of a background picture `size` % of the screen width wide, keeping the
 * aspect ratio of an `aspect` = height / width picture, centred on the screen
 * and moved by `offsetX`/`offsetY` % of the screen. Shared by the editor
 * (which renders the PNG at exactly width × height) and the generator.
 */
export function backgroundImageBox(
  img: { size: number; offsetX: number; offsetY: number },
  aspect: number,
  screen: { width: number; height: number },
): BackgroundImageBox {
  const width = Math.max(1, Math.round((img.size / 100) * screen.width));
  const height = Math.max(1, Math.round(width * aspect));
  const cx = screen.width / 2 + (img.offsetX / 100) * screen.width;
  const cy = screen.height / 2 + (img.offsetY / 100) * screen.height;
  return { x: Math.round(cx - width / 2), y: Math.round(cy - height / 2), width, height };
}

/** Channel levels of the 64-colour palette of MIP screens (2 bits per channel). */
export const MIP_LEVELS = [0x00, 0x55, 0xaa, 0xff] as const;
