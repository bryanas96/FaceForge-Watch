import { Router, type IRouter, type Request, type Response } from "express";
import { zipSync, zlibSync, strToU8 } from "fflate";
import { LayoutConfigSchema, type LayoutConfig, type Field } from "../lib/layoutConfig.js";
import { ZodError } from "zod";
import { createHash } from "crypto";
import {
  DEVICE_SPECS,
  SPORT_ICONS,
  SPORT_ICON_STROKES,
  resolveGarminFont,
  isNumericOnlyField,
  sportStackMetrics,
  PROGRESS_FIELD_TYPES,
  progressBarTop,
  progressSweep,
  progressColors,
  backgroundImageBox,
  pngDataUrlSize,
  fieldIconKey,
  fieldIconSvg,
  inlineIconMetrics,
  type BackgroundImageBox,
  type IconSport,
  type ProgressStyle,
} from "@workspace/api-zod";

const router: IRouter = Router();

// Map deviceId to Garmin Connect IQ product ID (monkeyc --device / manifest)
export const DEVICE_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(DEVICE_SPECS).map(([id, spec]) => [id, spec.productId]),
);

// Built-in font for a field on the configured device (same resolution the
// editor preview uses)
function fieldFont(config: LayoutConfig, field: Field) {
  return resolveGarminFont(config.device.id, field.style.fontSize, isNumericOnlyField(field as never));
}

// Fields drawn as a sport icon stacked above the value (mirrors the editor)
function sportIconOf(field: Field): IconSport | undefined {
  const f = field as unknown as { showIcon?: boolean; sport?: string };
  if (!f.showIcon) return undefined;
  return f.sport === "swim" || f.sport === "bike" || f.sport === "run" ? f.sport : undefined;
}

// SVG drawable for a sport icon, coloured and sized for one field
export function generateSportIconSvg(sport: IconSport, color: string, size: number): string {
  const c = /^#[0-9a-f]{6}$/i.test(color) ? color : "#FFFFFF";
  const shapes = SPORT_ICONS[sport]
    .map((s) => {
      const paint = s.fill ? `fill="${c}" stroke="none"` : `fill="none" stroke="${c}"`;
      return s.kind === "circle"
        ? `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" ${paint}/>`
        : `<path d="${s.d}" ${paint}/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" stroke-width="${SPORT_ICON_STROKES[sport]}" stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>`;
}

// Visible fields in draw order (z-order). Field indexes used for method and
// resource names refer to this list.
// Positions and sizes are emitted as integer literals (Monkey C drawing
// calls take pixels; this also keeps forms like 1e21 out of the source).
function drawOrder(config: LayoutConfig): Field[] {
  return config.fields
    .filter((f) => f.visible)
    .slice()
    .sort((a, b) => a.zIndex - b.zIndex)
    .map((f) => ({
      ...f,
      x: Math.round(f.x),
      y: Math.round(f.y),
      width: f.width !== undefined ? Math.round(f.width) : undefined,
      height: f.height !== undefined ? Math.round(f.height) : undefined,
    }));
}

// Text placed inside a `//` comment of generated source: a line break would
// end the comment and turn the rest into code, so collapse them to spaces.
function commentSafe(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").slice(0, 80);
}

// Activity.Sport constants per editor sport, for summing the on-device
// activity history. "all" (empty list) counts every activity.
const HISTORY_SPORTS: Record<string, string[]> = {
  run: ["SPORT_RUNNING"],
  bike: ["SPORT_CYCLING"],
  swim: ["SPORT_SWIMMING"],
  hike: ["SPORT_HIKING"],
  ski: ["SPORT_ALPINE_SKIING", "SPORT_CROSS_COUNTRY_SKIING"],
  all: [],
};

// Distance units: metres per unit and display format
const DISTANCE_UNITS: Record<string, { div: number; fmt: string }> = {
  km: { div: 1000, fmt: "%.1f" },
  mi: { div: 1609.344, fmt: "%.1f" },
  m: { div: 1, fmt: "%d" },
  yd: { div: 0.9144, fmt: "%d" },
};

/**
 * Monkey C that declares `outVar` and sets it to this week's total distance
 * (metres) or duration (seconds) for a sport, summed from
 * UserProfile.getUserActivityHistory (API 3.3+); null when unavailable.
 * The week starts on the watch's configured first day, like Garmin's own
 * weekly totals. Multisport activities count as one activity and are not
 * split into their legs.
 */
function weeklyHistorySumCode(
  sport: string,
  what: "distance" | "duration",
  outVar: string,
): { code: string; comment: string } {
  const sports = HISTORY_SPORTS[sport] ?? [];
  const sportTest = sports.length ? `(${sports.map((s) => `act.type == Activity.${s}`).join(" || ")}) && ` : "";
  const valueTest = what === "distance" ? "act.distance != null" : "act.duration != null";
  const add = what === "distance" ? "act.distance" : "act.duration.value()";
  return {
    comment: `this week's ${sport === "all" ? "activities" : `${sport} activities`} summed from the activity history`,
    code: `        var ${outVar} = null;
        if (UP has :getUserActivityHistory) {
            var settings = Sys.getDeviceSettings();
            var firstDay = Gregorian.DAY_MONDAY;
            if (settings has :firstDayOfWeek && settings.firstDayOfWeek != null) {
                firstDay = settings.firstDayOfWeek;
            }
            var todayInfo = Gregorian.info(Time.now(), Time.FORMAT_SHORT);
            var daysSince = (todayInfo.day_of_week - firstDay + 7) % 7;
            var weekStart = Time.today().subtract(new Time.Duration(daysSince * 86400)) as Time.Moment;
            var total = 0;
            var history = UP.getUserActivityHistory();
            var act = history.next();
            while (act != null) {
                if (${sportTest}${valueTest} && act.startTime != null
                        && !act.startTime.lessThan(weekStart)) {
                    total += ${add};
                }
                act = history.next();
            }
            ${outVar} = total;
        }`,
  };
}

/**
 * Monkey C that declares `outVar` with this week's distance in metres (or
 * null). Run and bike use Garmin's weekly-distance complications, which match
 * Garmin Connect; other sports sum the activity history. "all" mixes sports
 * with very different distances, so it has no source.
 */
function weeklyMetersCode(sport: string, outVar: string): { code: string; comment: string } {
  const complication =
    sport === "run" ? "COMPLICATION_TYPE_WEEKLY_RUN_DISTANCE"
    : sport === "bike" ? "COMPLICATION_TYPE_WEEKLY_BIKE_DISTANCE"
    : null;
  if (complication) {
    return {
      comment: `weekly total from ${complication} (metres, API 4.2+)`,
      code: `        var ${outVar} = complicationValue(Complications.${complication});`,
    };
  }
  if (sport === "all") {
    return { comment: "no combined weekly distance source", code: `        var ${outVar} = null;` };
  }
  return weeklyHistorySumCode(sport, "distance", outVar);
}

// Field types whose value is read from Toybox.Complications (API 4.2+).
// Those layouts need the ComplicationSubscriber permission and the
// complicationValue() helper in the generated view.
const COMPLICATION_FIELD_TYPES = new Set<Field["type"]>([
  "SPO2",
  "STRESS",
  "BODY_BATTERY",
  "SLEEP_SCORE",
  "RESPIRATION_RATE",
  "RECOVERY_TIME",
  "TRAINING_STATUS",
]);

function usesComplications(config: LayoutConfig): boolean {
  return drawOrder(config).some(
    (f) =>
      COMPLICATION_FIELD_TYPES.has(f.type) ||
      (f.type === "WEEKLY_DISTANCE" && (f.sport === "run" || f.sport === "bike")) ||
      (f.type === "WEEKLY_GOAL" && f.metric === "distance" && (f.sport === "run" || f.sport === "bike")),
  );
}

// Monkey C helper emitted into the view when any field uses complications.
// getComplication() throws when the device or firmware does not publish the
// type, so every read is guarded and falls back to null ("--" on screen).
const COMPLICATION_HELPER = `
    // Latest value of a Connect IQ complication, or null when this
    // device/firmware does not publish it
    function complicationValue(type) {
        if (!(Toybox has :Complications)) {
            return null;
        }
        try {
            var comp = Complications.getComplication(new Complications.Id(type));
            if (comp != null) {
                return comp.value;
            }
        } catch (e) {
        }
        return null;
    }`;

// Escape text for use inside XML element content / attribute values
export function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Connect IQ identifies an app by the manifest's application id: two watch
// faces sharing an id overwrite each other on the device. Use the project's
// own appId when present; otherwise derive a stable UUID from its identity so
// re-exporting the same project keeps the same id.
export function resolveAppId(config: LayoutConfig): string {
  const explicit = config.meta.appId;
  if (explicit && UUID_RE.test(explicit)) return explicit.toLowerCase();

  const hex = createHash("sha256")
    .update(`faceforge:${config.meta.name}:${config.meta.createdAt}`)
    .digest("hex");
  // Format as an RFC 4122 version-5-style UUID (variant bits set)
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    "5" + hex.slice(13, 16),
    variant + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join("-");
}

// ── Launcher icon ───────────────────────────────────────────────────────────
// The manifest must declare a launcherIcon. We draw a simple filled circle in
// the project's accent colour and encode it as a PNG (RGBA, no dependencies
// beyond fflate's zlib). monkeyc scales it to each device's icon size.

const LAUNCHER_ICON_SIZE = 40;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(strToU8(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function parseHexRgb(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? "");
  if (!m) return fallback;
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff];
}

export function generateLauncherIconPng(config: LayoutConfig): Uint8Array {
  const size = LAUNCHER_ICON_SIZE;
  const [r, g, b] = parseHexRgb(config.display.accentColor, [0x00, 0xc2, 0xff]);

  // Raw scanlines: filter byte 0 + RGBA pixels
  const raw = new Uint8Array(size * (1 + size * 4));
  const c = (size - 1) / 2;
  const radius = size / 2 - 1;
  for (let y = 0; y < size; y++) {
    const row = y * (1 + size * 4);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const inside = (x - c) ** 2 + (y - c) ** 2 <= radius ** 2;
      const p = row + 1 + x * 4;
      raw[p] = r;
      raw[p + 1] = g;
      raw[p + 2] = b;
      raw[p + 3] = inside ? 0xff : 0x00;
    }
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, size);
  ihdrView.setUint32(4, size);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  // compression, filter, interlace = 0

  const signature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const parts = [
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlibSync(raw)),
    pngChunk("IEND", new Uint8Array(0)),
  ];
  const png = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) {
    png.set(p, off);
    off += p.length;
  }
  return png;
}

// The background picture of a layout: the PNG the editor rendered and where
// it goes on this device's screen. The editor renders it at exactly the box
// size; if the device changed since (layout sent by another client), the
// resource compiler rescales it to the box instead.
interface BackgroundImageAsset {
  bytes: Uint8Array;
  box: BackgroundImageBox;
  /** The PNG is not box-sized and needs scaleX/scaleY */
  rescale: boolean;
}

function backgroundImageAsset(config: LayoutConfig): BackgroundImageAsset | null {
  const img = config.display.backgroundImage;
  if (!img) return null;
  const size = pngDataUrlSize(img.png);
  if (!size) return null;
  const box = backgroundImageBox(img, size.height / size.width, config.device);
  const bytes = new Uint8Array(Buffer.from(img.png.slice(img.png.indexOf(",") + 1), "base64"));
  return { bytes, box, rescale: size.width !== box.width || size.height !== box.height };
}

function backgroundImageBitmapXml(config: LayoutConfig): string {
  const asset = backgroundImageAsset(config);
  if (!asset) return "";
  // The editor already reduced the colours to the screen palette (and
  // dithered when asked), so the compiler must not dither again.
  // Plain numbers are pixels (monkeyc rejects "px", and pixel values with
  // scaleRelativeTo="image" fail to build)
  const scale = asset.rescale ? ` scaleX="${asset.box.width}" scaleY="${asset.box.height}"` : "";
  return `
    <bitmap id="BackgroundImage" filename="background_image.png" dithering="none"${scale}/>`;
}

function backgroundImageFiles(config: LayoutConfig): Record<string, Uint8Array> {
  const asset = backgroundImageAsset(config);
  return asset ? { "resources/drawables/background_image.png": asset.bytes } : {};
}

// The icon beside a field's value (FIELD_ICON_SHAPES), or undefined
function fieldIconOf(field: Field): string | undefined {
  return fieldIconKey(field as unknown as { type: string; showIcon?: boolean; sport?: string });
}

// Generate resources/drawables/drawables.xml (launcher icon, background
// image, sport icons, field icons)
export function generateDrawablesXml(config: LayoutConfig): string {
  const iconBitmaps = drawOrder(config)
    .flatMap((f, i) => [
      sportIconOf(f) ? `    <bitmap id="SportIcon${i}" filename="sport_icon_${i}.svg"/>` : "",
      fieldIconOf(f) ? `    <bitmap id="FieldIcon${i}" filename="field_icon_${i}.svg"/>` : "",
    ])
    .filter(Boolean)
    .join("\n");
  return `<?xml version="1.0"?>
<!-- resources/drawables/drawables.xml — Generated by FaceForge -->
<drawables>
    <bitmap id="LauncherIcon" filename="launcher_icon.png"/>${backgroundImageBitmapXml(config)}
${iconBitmaps}
</drawables>`;
}

// SVG files for every field icon, sized for the field's font on this device
function generateFieldIconFiles(config: LayoutConfig): Record<string, Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  drawOrder(config).forEach((f, i) => {
    const key = fieldIconOf(f);
    if (!key) return;
    const { size } = inlineIconMetrics(fieldFont(config, f).height);
    files[`resources/drawables/field_icon_${i}.svg`] = strToU8(fieldIconSvg(key, f.style.color, size));
  });
  return files;
}

// SVG files for every sport icon, keyed by path in the project
function generateSportIconFiles(config: LayoutConfig): Record<string, Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  drawOrder(config).forEach((f, i) => {
    const sport = sportIconOf(f);
    if (!sport) return;
    const { iconSize } = sportStackMetrics(f.style.fontSize, fieldFont(config, f).height);
    files[`resources/drawables/sport_icon_${i}.svg`] = strToU8(
      generateSportIconSvg(sport, f.style.color, iconSize),
    );
  });
  return files;
}

function appDisplayName(config: LayoutConfig): string {
  const name = config.meta.name.trim();
  return name.length > 0 ? name : "FaceForge Watch Face";
}

// The editor canvas centres each field's box on (x, y)
// (translate(-50%, -50%)); `align` only positions the text inside the box
// when the field has an explicit width. Reproduce that with drawText's
// anchor: VCENTER for the vertical axis, and for left/right alignment anchor
// at the box edge instead of its centre.
function textAnchor(field: Field): { x: number; justify: string } {
  const w = field.width;
  if (w && field.style.align === "left") {
    return { x: field.x - Math.floor(w / 2), justify: "Gfx.TEXT_JUSTIFY_LEFT | Gfx.TEXT_JUSTIFY_VCENTER" };
  }
  if (w && field.style.align === "right") {
    return { x: field.x + Math.floor(w / 2), justify: "Gfx.TEXT_JUSTIFY_RIGHT | Gfx.TEXT_JUSTIFY_VCENTER" };
  }
  return { x: field.x, justify: "Gfx.TEXT_JUSTIFY_CENTER | Gfx.TEXT_JUSTIFY_VCENTER" };
}

// Generate the WatchFace.mc Monkey C source file
export function generateWatchFaceMc(config: LayoutConfig): string {
  // Draw in z-order so the exported face layers like the editor canvas
  const visibleFields = drawOrder(config);

  // Each field is rendered by its own method, so every field gets its own
  // local scope: several fields of the same type (or sharing helper names like
  // `actInfo`/`timeValue`) never produce duplicate `var` declarations.
  const fieldCalls = visibleFields
    .map((field, i) => `        drawField${i}(dc); // ${field.type}`)
    .join("\n");

  const fieldMethods = visibleFields
    .map((field, i) => generateFieldCode(config, field, i))
    .join("\n\n");

  // Icon bitmaps are loaded once in onLayout, not on every update
  const icons = visibleFields.flatMap((f, i) => [
    ...(sportIconOf(f) ? [{ member: `sportIcon${i}`, id: `SportIcon${i}` }] : []),
    ...(fieldIconOf(f) ? [{ member: `fieldIcon${i}`, id: `FieldIcon${i}` }] : []),
  ]);
  const iconMembers = icons.map((ic) => `    var ${ic.member};`).join("\n");
  const iconLoads = icons
    .map((ic) => `        ${ic.member} = Ui.loadResource(Rez.Drawables.${ic.id});`)
    .join("\n");
  const complicationsImport = usesComplications(config) ? "\nusing Toybox.Complications;" : "";

  // Background picture: loaded once, drawn right after the background colour.
  // AMOLED watches blank a low-power face that lights too many pixels, so the
  // picture is left out while asleep on screens that need burn-in protection.
  const bgAsset = backgroundImageAsset(config);
  const bgMembers = bgAsset
    ? `
    var bgImage;
    var isSleeping = false;
    var burnInProtection = false;`
    : "";
  const bgInit = bgAsset
    ? `
        var settings = Sys.getDeviceSettings();
        if (settings has :requiresBurnInProtection) {
            burnInProtection = settings.requiresBurnInProtection;
        }`
    : "";
  const bgLoad = bgAsset
    ? `
        bgImage = Ui.loadResource(Rez.Drawables.BackgroundImage);`
    : "";
  const bgDraw = bgAsset
    ? `

        // ── Background image (${bgAsset.box.width}x${bgAsset.box.height}) ──
        if (bgImage != null && !(isSleeping && burnInProtection)) {
            dc.drawBitmap(${bgAsset.box.x}, ${bgAsset.box.y}, bgImage);
        }`
    : "";
  const sleepChange = (asleep: boolean) =>
    bgAsset
      ? `
        isSleeping = ${asleep};
        Ui.requestUpdate();`
      : "";

  return `// WatchFace.mc — Generated by FaceForge
// Device: ${config.device.id} | Theme: ${config.display.theme}
// Layout: "${commentSafe(config.meta.name)}" — Created: ${commentSafe(config.meta.createdAt)}
// DO NOT EDIT — regenerate from FaceForge

using Toybox.WatchUi as Ui;
using Toybox.Graphics as Gfx;
using Toybox.Lang as Lang;
using Toybox.System as Sys;
using Toybox.ActivityMonitor as Act;
using Toybox.UserProfile as UP;
using Toybox.Weather;
using Toybox.Time;
using Toybox.Time.Gregorian;
using Toybox.SensorHistory;
using Toybox.Activity;${complicationsImport}

class WatchFaceView extends Ui.WatchFace {${bgMembers}
${iconMembers}

    function initialize() {
        WatchFace.initialize();${bgInit}
    }

    function onLayout(dc) {
        // Layout dimensions: ${config.device.width}x${config.device.height}${bgLoad}
${iconLoads}
    }

    function onShow() {
    }

    function onUpdate(dc) {
        // ── Background ────────────────────────────────────────────────
        ${generateBackgroundCode(config)}${bgDraw}

        // ── Field Rendering ───────────────────────────────────────────
${fieldCalls}
    }

    function onHide() {
    }

    function onExitSleep() {${sleepChange(false)}
    }

    function onEnterSleep() {${sleepChange(true)}
    }
${usesComplications(config) ? COMPLICATION_HELPER + "\n" : ""}
${fieldMethods}

}`;
}

// Generate source/WatchFaceApp.mc — the application entry point declared in
// manifest.xml. Connect IQ requires the entry class to extend AppBase and
// return the initial view from getInitialView().
export function generateAppMc(config: LayoutConfig): string {
  return `// WatchFaceApp.mc — Generated by FaceForge
// Application entry point for device: ${config.device.id}
// DO NOT EDIT — regenerate from FaceForge

using Toybox.Application as App;
using Toybox.WatchUi as Ui;

class WatchFaceApp extends App.AppBase {

    function initialize() {
        AppBase.initialize();
    }

    function onStart(state) {
    }

    function onStop(state) {
    }

    function getInitialView() {
        return [ new WatchFaceView() ];
    }

    function onSettingsChanged() {
        Ui.requestUpdate();
    }

}`;
}

function generateBackgroundCode(config: LayoutConfig): string {
  const bg = config.display.background;
  if (bg.type === "solid") {
    return `dc.setColor(${hexToGarmin(bg.color)}, ${hexToGarmin(bg.color)});
        dc.fillRectangle(0, 0, dc.getWidth(), dc.getHeight());`;
  }
  if (bg.type === "gradient") {
    return `// Gradient background (${commentSafe(bg.colorStart)} → ${commentSafe(bg.colorEnd)}, ${Math.round(bg.angle)}°)
        // Garmin SDK does not support native gradients; approximate with solid fill
        dc.setColor(${hexToGarmin(bg.colorStart)}, ${hexToGarmin(bg.colorStart)});
        dc.fillRectangle(0, 0, dc.getWidth(), dc.getHeight());`;
  }
  return `dc.setColor(Gfx.COLOR_BLACK, Gfx.COLOR_BLACK);
        dc.fillRectangle(0, 0, dc.getWidth(), dc.getHeight());`;
}

// Only an exact #RRGGBB becomes a colour literal; anything else (which the
// schema already rejects) falls back to white instead of reaching the source.
function hexToGarmin(hex: string): string {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  return m ? `0x${m[1].toUpperCase()}` : "Gfx.COLOR_WHITE";
}

function generateFieldCode(config: LayoutConfig, field: Field, index: number): string {
  const resolvedFont = fieldFont(config, field);
  const font = resolvedFont.constant;
  const color = hexToGarmin(field.style.color);
  const prefix = field.style.prefix ? JSON.stringify(field.style.prefix) : '""';
  const suffix = field.style.suffix ? JSON.stringify(field.style.suffix) : '""';

  // Background shape
  const bgShape = field.style.backgroundShape && field.style.backgroundShape !== "none"
    ? generateBackgroundShape(field)
    : "";

  let dataCode = "";
  // Monkey C that sets `progress` (0..1) from variables of dataCode, for
  // fields with a progressStyle. Fields that set it inline leave this empty.
  let progressCode = "";

  switch (field.type) {
    // ── Time & Date ─────────────────────────────────────────────────
    case "TIME": {
      const is12h = field.format === "12h";
      const showSec = field.showSeconds;
      if (is12h) {
        dataCode = `
        // TIME (12h): Draw current time in 12-hour format
        var now = Gregorian.info(Time.now(), Time.FORMAT_SHORT);
        var hour12 = now.hour % 12;
        if (hour12 == 0) { hour12 = 12; }
        var ampm = now.hour < 12 ? "AM" : "PM";
        var timeStr;
        if (${showSec}) {
            timeStr = Lang.format("$1$:$2$:$3$ $4$", [hour12.format("%d"), now.min.format("%02d"), now.sec.format("%02d"), ampm]);
        } else {
            timeStr = Lang.format("$1$:$2$ $3$", [hour12.format("%d"), now.min.format("%02d"), ampm]);
        }
        var timeValue = ${prefix} + timeStr + ${suffix};`;
      } else {
        dataCode = `
        // TIME (24h): Draw current time in 24-hour format
        var now = Gregorian.info(Time.now(), Time.FORMAT_SHORT);
        var timeStr;
        if (${showSec}) {
            timeStr = Lang.format("$1$:$2$:$3$", [now.hour.format("%02d"), now.min.format("%02d"), now.sec.format("%02d")]);
        } else {
            timeStr = Lang.format("$1$:$2$", [now.hour.format("%02d"), now.min.format("%02d")]);
        }
        var timeValue = ${prefix} + timeStr + ${suffix};`;
      }
      break;
    }
    case "DATE": {
      dataCode = `
        // DATE: "WED 21 MAY" — FORMAT_MEDIUM gives day/month names in the
        // watch's own language (e.g. "QUA 21 MAI" on a Portuguese watch)
        var dNow = Gregorian.info(Time.now(), Time.FORMAT_MEDIUM);
        var dateStr = (dNow.day_of_week + " " + dNow.day.format("%02d") + " " + dNow.month).toUpper();
        var timeValue = ${prefix} + dateStr + ${suffix};`;
      break;
    }
    // ── Health ───────────────────────────────────────────────────────
    case "HEART_RATE": {
      dataCode = `
        // HEART_RATE: Fetch latest heart rate from history
        var hrHistory = Act.getHeartRateHistory(1, true);
        var hrSample = hrHistory.next();
        var hrValue = "--";
        if (hrSample != null && hrSample.heartRate != Act.INVALID_HR_SAMPLE) {
            hrValue = hrSample.heartRate.toString();
        }
        var timeValue = ${prefix} + hrValue + ${suffix};`;
      break;
    }
    case "HRV": {
      dataCode = `
        // HRV: Connect IQ exposes no HRV status API to watch faces (checked
        // against SDK 9.2 — no ActivityMonitor/UserProfile member or
        // Complication type), so this field shows a placeholder.
        var hrvStatus = "--";
        var timeValue = ${prefix} + hrvStatus + ${suffix};`;
      break;
    }
    case "SPO2": {
      dataCode = `
        // SPO2: latest Pulse Ox (complication, else sensor history)
        var spo2Value = "--";
        var spo2 = complicationValue(Complications.COMPLICATION_TYPE_PULSE_OX);
        if (spo2 != null) {
            spo2Value = spo2.format("%d") + "%";
        } else if (SensorHistory has :getOxygenSaturationHistory) {
            var spo2Iter = SensorHistory.getOxygenSaturationHistory({:period => 1});
            if (spo2Iter != null) {
                var spo2Sample = spo2Iter.next();
                if (spo2Sample != null && spo2Sample.data != null) {
                    spo2Value = spo2Sample.data.format("%d") + "%";
                }
            }
        }
        var timeValue = ${prefix} + spo2Value + ${suffix};`;
      break;
    }
    case "STRESS": {
      dataCode = `
        // STRESS: current stress level, 0-100 (complication, else the
        // 30-second rolling score from ActivityMonitor, API 5.0+)
        var stressValue = "--";
        var stress = complicationValue(Complications.COMPLICATION_TYPE_STRESS);
        if (stress == null) {
            var actInfo = Act.getInfo();
            if (actInfo has :stressScore) {
                stress = actInfo.stressScore;
            }
        }
        if (stress != null) {
            stressValue = stress.format("%d");
        }
        var timeValue = ${prefix} + stressValue + ${suffix};`;
      progressCode = percentProgress("stress");
      break;
    }
    case "BODY_BATTERY": {
      dataCode = `
        // BODY_BATTERY: 0-100 (complication, else latest sensor history sample)
        var bbValue = "--";
        var bb = complicationValue(Complications.COMPLICATION_TYPE_BODY_BATTERY);
        if (bb == null && SensorHistory has :getBodyBatteryHistory) {
            var bbIter = SensorHistory.getBodyBatteryHistory({:period => 1});
            if (bbIter != null) {
                var bbSample = bbIter.next();
                if (bbSample != null) {
                    bb = bbSample.data;
                }
            }
        }
        if (bb != null) {
            bbValue = bb.format("%d");
        }
        var timeValue = ${prefix} + bbValue + ${suffix};`;
      progressCode = percentProgress("bb");
      break;
    }
    case "SLEEP_SCORE": {
      dataCode = `
        // SLEEP_SCORE: 0-100 via COMPLICATION_TYPE_SLEEP_SCORE, which needs
        // API 6.0.2. Referenced by its numeric id (42) so the project still
        // compiles for API 5.x devices, where it simply shows "--".
        var sleepValue = "--";
        var sleep = complicationValue(42);
        if (sleep != null) {
            sleepValue = sleep.format("%d");
        }
        var timeValue = ${prefix} + sleepValue + ${suffix};`;
      progressCode = percentProgress("sleep");
      break;
    }
    case "RESPIRATION_RATE": {
      dataCode = `
        // RESPIRATION_RATE: breaths per minute (complication, else
        // ActivityMonitor.Info.respirationRate, API 3.3+)
        var respValue = "--";
        var resp = complicationValue(Complications.COMPLICATION_TYPE_RESPIRATION_RATE);
        if (resp == null) {
            var actInfo = Act.getInfo();
            if (actInfo has :respirationRate) {
                resp = actInfo.respirationRate;
            }
        }
        if (resp != null) {
            respValue = resp.format("%d") + " rpm";
        }
        var timeValue = ${prefix} + respValue + ${suffix};`;
      break;
    }
    // ── Fitness ──────────────────────────────────────────────────────
    case "STEPS": {
      dataCode = `
        // STEPS: Fetch today's step count
        var actInfo = Act.getInfo();
        var stepsValue = "--";
        if (actInfo != null && actInfo.steps != null) {
            stepsValue = actInfo.steps.toString();
        }
        var timeValue = ${prefix} + stepsValue + ${suffix};`;
      break;
    }
    case "CALORIES": {
      dataCode = `
        // CALORIES: Fetch calories burned today
        var actInfo = Act.getInfo();
        var calValue = "--";
        if (actInfo != null && actInfo.calories != null) {
            calValue = actInfo.calories.toString();
        }
        var timeValue = ${prefix} + calValue + ${suffix};`;
      break;
    }
    case "FLOORS": {
      dataCode = `
        // FLOORS: Fetch floors climbed today
        var actInfo = Act.getInfo();
        var floorsValue = "--";
        if (actInfo != null && actInfo.floorsClimbed != null) {
            floorsValue = actInfo.floorsClimbed.toString();
        }
        var timeValue = ${prefix} + floorsValue + ${suffix};`;
      break;
    }
    case "INTENSITY_MINUTES": {
      dataCode = `
        // INTENSITY_MINUTES: Fetch weekly intensity minutes
        var actInfo = Act.getInfo();
        var intValue = "--";
        // activeMinutesWeek is an ActiveMinutes object; .total already counts
        // vigorous minutes double, matching Garmin's intensity-minutes figure.
        if (actInfo != null && actInfo.activeMinutesWeek != null && actInfo.activeMinutesWeek.total != null) {
            intValue = actInfo.activeMinutesWeek.total.toString() + " min";
        }
        var timeValue = ${prefix} + intValue + ${suffix};`;
      // Against the weekly goal set on the watch (default 150 min)
      progressCode = `
        if (actInfo != null && actInfo.activeMinutesWeek != null && actInfo.activeMinutesWeek.total != null
                && actInfo.activeMinutesWeekGoal != null && actInfo.activeMinutesWeekGoal > 0) {
            progress = actInfo.activeMinutesWeek.total.toFloat() / actInfo.activeMinutesWeekGoal;
        }`;
      break;
    }
    case "VO2MAX": {
      dataCode = `
        // VO2MAX: Fetch VO2 Max value
        var vo2Value = "--";
        var profile = UP.getProfile();
        if (profile != null && profile.vo2maxRunning != null) {
            vo2Value = profile.vo2maxRunning.format("%d");
        }
        var timeValue = ${prefix} + vo2Value + ${suffix};`;
      break;
    }
    case "RECOVERY_TIME": {
      dataCode = `
        // RECOVERY_TIME: hours left, rounded up like Garmin's own widget.
        // Complication gives minutes; ActivityMonitor.Info.timeToRecovery
        // (API 3.3+) gives hours.
        var recValue = "--";
        var recMin = complicationValue(Complications.COMPLICATION_TYPE_RECOVERY_TIME);
        if (recMin != null) {
            recValue = ((recMin.toNumber() + 59) / 60).format("%d") + "h";
        } else {
            var actInfo = Act.getInfo();
            if (actInfo has :timeToRecovery && actInfo.timeToRecovery != null) {
                recValue = actInfo.timeToRecovery.format("%d") + "h";
            }
        }
        var timeValue = ${prefix} + recValue + ${suffix};`;
      break;
    }
    case "TRAINING_STATUS": {
      dataCode = `
        // TRAINING_STATUS: the watch's own label (a String, in the watch's
        // language) from COMPLICATION_TYPE_TRAINING_STATUS
        var tsValue = "--";
        var ts = complicationValue(Complications.COMPLICATION_TYPE_TRAINING_STATUS);
        if (ts != null) {
            tsValue = ts.toString().toUpper();
        }
        var timeValue = ${prefix} + tsValue + ${suffix};`;
      break;
    }
    case "TRAINING_LOAD": {
      dataCode = `
        // TRAINING_LOAD: Connect IQ exposes no training-load API to watch
        // faces (checked against SDK 9.2: no UserProfile/ActivityMonitor
        // member or Complication type), so this field shows a placeholder.
        var tlValue = "--";
        var timeValue = ${prefix} + tlValue + ${suffix};`;
      break;
    }
    // ── Activity Metrics ────────────────────────────────────────────
    case "WEEKLY_DISTANCE": {
      const unit = field.unit;
      const unitSuffix = field.showUnit === false ? "" : ` ${unit}`;
      const { div, fmt } = DISTANCE_UNITS[unit] ?? DISTANCE_UNITS.km;
      const source = weeklyMetersCode(field.sport, "wdMeters");
      dataCode = `
        // WEEKLY_DISTANCE (${field.sport}): ${source.comment}
        var wdValue = "--";
${source.code}
        if (wdMeters != null) {
            wdValue = (wdMeters.toFloat() / ${div}).format("${fmt}") + "${unitSuffix}";
        }
        var timeValue = ${prefix} + wdValue + ${suffix};`;
      if (field.goal && field.goal > 0) {
        progressCode = `
        if (wdMeters != null) {
            progress = wdMeters.toFloat() / ${field.goal * div};
        }`;
      }
      break;
    }
    case "WEEKLY_DURATION": {
      const source = weeklyHistorySumCode(field.sport, "duration", "wdurSeconds");
      const display =
        field.format === "minutes"
          ? `wdurValue = (wdurSeconds / 60).format("%d") + " min";`
          : `var wdurMinutes = wdurSeconds / 60;
            wdurValue = (wdurMinutes / 60).format("%d") + "h " + (wdurMinutes % 60).format("%02d") + "m";`;
      dataCode = `
        // WEEKLY_DURATION (${field.sport}): ${source.comment}
        var wdurValue = "--";
${source.code}
        if (wdurSeconds != null) {
            ${display}
        }
        var timeValue = ${prefix} + wdurValue + ${suffix};`;
      break;
    }
    case "WEEKLY_GOAL": {
      // Progress towards the goal, shown as a percentage. The goal is in the
      // field's unit: km/mi/m/yd for distance, h or min for duration.
      const unit = field.unit.trim().toLowerCase();
      let source: { code: string; comment: string } | null = null;
      let goalBase = 0; // goal converted to metres or seconds
      let currentVar = "";
      if (field.metric === "distance") {
        source = weeklyMetersCode(field.sport, "wgCurrent");
        goalBase = field.goal * (DISTANCE_UNITS[unit] ?? DISTANCE_UNITS.km).div;
        currentVar = "wgCurrent";
      } else if (field.metric === "duration") {
        source = weeklyHistorySumCode(field.sport, "duration", "wgCurrent");
        goalBase = field.goal * (unit.startsWith("min") ? 60 : 3600);
        currentVar = "wgCurrent";
      }
      if (source && goalBase > 0) {
        dataCode = `
        // WEEKLY_GOAL (${field.sport} ${field.metric}, goal ${field.goal} ${commentSafe(field.unit)}): ${source.comment}
        var wgValue = "--";
${source.code}
        if (${currentVar} != null) {
            progress = ${currentVar}.toFloat() / ${goalBase};
            wgValue = (progress * 100).format("%d") + "%";
        }
        var timeValue = ${prefix} + wgValue + ${suffix};`;
      } else {
        // Weekly calories (or a zero goal) have no data source
        dataCode = `
        // WEEKLY_GOAL (${field.sport} ${field.metric}): no data source for this metric
        var wgValue = "--";
        var timeValue = ${prefix} + wgValue + ${suffix};`;
      }
      break;
    }
    case "COUNTDOWN": {
      const targetDate = field.targetDate;
      const label = commentSafe(field.label);
      const cdFmt = field.format;
      // Emit the date as three integer literals (never the raw string)
      const [cdYear, cdMonth, cdDay] = targetDate.split("-").map((p) => parseInt(p, 10) || 1);
      let cdDisplayCode = "";
      if (cdFmt === "weeks") {
        cdDisplayCode = `var weeksLeft = (daysLeft / 7).toNumber();
        var cdValue = weeksLeft > 0 ? weeksLeft.toString() + "w" : "This week";`;
      } else if (cdFmt === "daysAndHours") {
        cdDisplayCode = `var totalHours = (diff.value() / 3600).toNumber();
        var days = (totalHours / 24).toNumber();
        var hours = totalHours % 24;
        var cdValue = days > 0 ? days.toString() + "d " + hours.toString() + "h" : (hours > 0 ? hours.toString() + "h" : "Now");`;
      } else {
        cdDisplayCode = `var cdValue = daysLeft > 0 ? daysLeft.toString() + "d" : "Today";`;
      }
      dataCode = `
        // COUNTDOWN: Time until ${label} (${cdYear}-${cdMonth}-${cdDay}) — format: ${cdFmt}
        var now = Time.now();
        var targetMoment = Gregorian.moment({:year => ${cdYear}, :month => ${cdMonth}, :day => ${cdDay}, :hour => 0, :minute => 0, :second => 0});
        var diff = targetMoment.subtract(now);
        var daysLeft = (diff.value() / 86400).toNumber();
        ${cdDisplayCode}
        var timeValue = ${prefix} + cdValue + ${suffix};`;
      break;
    }
    // ── Environment ──────────────────────────────────────────────────
    case "WEATHER": {
      dataCode = `
        // WEATHER: Fetch current weather conditions
        var wxValue = "--";
        if (Weather has :getCurrentConditions) {
            var wx = Weather.getCurrentConditions();
            if (wx != null && wx.temperature != null) {
                wxValue = wx.temperature.format("%d") + "°";
            }
        }
        var timeValue = ${prefix} + wxValue + ${suffix};`;
      break;
    }
    case "TEMPERATURE": {
      dataCode = `
        // TEMPERATURE: Fetch ambient temperature
        var tempValue = "--";
        if (Weather has :getCurrentConditions) {
            var wx = Weather.getCurrentConditions();
            if (wx != null && wx.temperature != null) {
                tempValue = wx.temperature.format("%d") + "°${field.unit}";
            }
        }
        var timeValue = ${prefix} + tempValue + ${suffix};`;
      break;
    }
    case "UV_INDEX": {
      dataCode = `
        // UV_INDEX: Fetch UV index
        var uvValue = "--";
        if (Weather has :getCurrentConditions) {
            var wx = Weather.getCurrentConditions();
            if (wx != null && wx.uvIndex != null) {
                // uvIndex is a Float — round for display (toString gives "3.000000")
                uvValue = "UV " + wx.uvIndex.format("%d");
            }
        }
        var timeValue = ${prefix} + uvValue + ${suffix};`;
      break;
    }
    case "HUMIDITY": {
      dataCode = `
        // HUMIDITY: Fetch relative humidity
        var humValue = "--";
        if (Weather has :getCurrentConditions) {
            var wx = Weather.getCurrentConditions();
            if (wx != null && wx.relativeHumidity != null) {
                humValue = wx.relativeHumidity.format("%d") + "%";
            }
        }
        var timeValue = ${prefix} + humValue + ${suffix};`;
      break;
    }
    case "SUNRISE": {
      dataCode = `
        // SUNRISE/SUNSET: Fetch sun times
        // Weather.getSunrise/getSunset(location, moment) need a position; use the
        // location of the latest weather observation (synced from the phone).
        var sunValue = "--";
        if (Weather has :getSunrise) {
            var sunWx = Weather.getCurrentConditions();
            if (sunWx != null && sunWx.observationLocationPosition != null) {
                var sunMoment = ${field.show === "sunset" ? "Weather.getSunset" : "Weather.getSunrise"}(sunWx.observationLocationPosition, Time.now());
                if (sunMoment != null) {
                    var sunInfo = Gregorian.info(sunMoment, Time.FORMAT_SHORT);
                    sunValue = sunInfo.hour.format("%02d") + ":" + sunInfo.min.format("%02d");
                }
            }
        }
        var timeValue = ${prefix} + sunValue + ${suffix};`;
      break;
    }
    // ── Device ───────────────────────────────────────────────────────
    case "BATTERY": {
      const displayAs = field.displayAs;
      if (displayAs === "icon") {
        dataCode = `
        // BATTERY (icon): Show battery level as text indicator
        var stats = Sys.getSystemStats();
        var batValue = "--";
        if (stats != null && stats.battery != null) {
            var pct = stats.battery.toNumber();
            if (pct > 75) { batValue = "BATT: FULL"; }
            else if (pct > 50) { batValue = "BATT: HIGH"; }
            else if (pct > 25) { batValue = "BATT: MED"; }
            else { batValue = "BATT: LOW"; }
        }
        var timeValue = ${prefix} + batValue + ${suffix};`;
      } else if (displayAs === "both") {
        dataCode = `
        // BATTERY (both): Show battery percentage + indicator
        var stats = Sys.getSystemStats();
        var batValue = "--";
        if (stats != null && stats.battery != null) {
            var pct = stats.battery.toNumber();
            // ASCII gauge — built-in fonts have no block/dot symbol glyphs
            var icon = pct > 75 ? "[||||]" : pct > 50 ? "[||| ]" : pct > 25 ? "[||  ]" : "[|   ]";
            batValue = pct.format("%d") + "% " + icon;
        }
        var timeValue = ${prefix} + batValue + ${suffix};`;
      } else {
        dataCode = `
        // BATTERY (percent): Fetch system battery level
        var stats = Sys.getSystemStats();
        var batValue = "--";
        if (stats != null && stats.battery != null) {
            batValue = stats.battery.format("%d") + "%";
        }
        var timeValue = ${prefix} + batValue + ${suffix};`;
      }
      break;
    }
    case "NOTIFICATIONS": {
      dataCode = `
        // NOTIFICATIONS: Fetch pending notification count (System.DeviceSettings)
        var settings = Sys.getDeviceSettings();
        var notifValue = "0";
        if (settings != null && settings.notificationCount != null) {
            notifValue = settings.notificationCount.toString();
        }
        var timeValue = ${prefix} + notifValue + ${suffix};`;
      break;
    }
    case "BLUETOOTH": {
      dataCode = `
        // BLUETOOTH: Show phone connection status (System.DeviceSettings)
        var settings = Sys.getDeviceSettings();
        var btValue = (settings != null && settings.phoneConnected) ? "BT" : "--";
        var timeValue = ${prefix} + btValue + ${suffix};`;
      break;
    }
    case "DO_NOT_DISTURB": {
      dataCode = `
        // DO NOT DISTURB: Show DND status (System.DeviceSettings)
        var settings = Sys.getDeviceSettings();
        var dndValue = (settings != null && settings has :doNotDisturb && settings.doNotDisturb) ? "DND" : "";
        var timeValue = ${prefix} + dndValue + ${suffix};`;
      break;
    }
    case "ALARM": {
      dataCode = `
        // ALARM: Show next alarm time
        var alarmValue = "--";
        var settings = Sys.getDeviceSettings();
        if (settings != null && settings.alarmCount > 0) {
            alarmValue = "Alarm set";
        }
        var timeValue = ${prefix} + alarmValue + ${suffix};`;
      break;
    }
    case "CUSTOM_TEXT": {
      const text = (field as { text: string }).text || "";
      // JSON.stringify produces a properly escaped Monkey C string literal
      // (handles \, ", \n, \r, \t and all other special chars)
      const escapedText = JSON.stringify(text);
      dataCode = `
        // CUSTOM_TEXT: Static label
        var timeValue = ${prefix} + ${escapedText} + ${suffix};`;
      break;
    }
    default: {
      const fieldAny = field as unknown as { type: string };
      dataCode = `
        // ${fieldAny.type}: Data field
        var timeValue = ${prefix} + "--" + ${suffix};`;
    }
  }

  const anchor = textAnchor(field);
  const sport = sportIconOf(field);
  const stack = sport ? sportStackMetrics(field.style.fontSize, resolvedFont.height) : null;
  const textCenterY = field.y + (stack ? stack.textCenter : 0);

  // Progress indicator, drawn under the text. `progress` is declared for
  // every progress-capable field: WEEKLY_GOAL sets it inside dataCode.
  const ps = progressStyleOf(field);
  const progressDecl = PROGRESS_FIELD_TYPES.has(field.type) ? `\n        var progress = null;` : "";
  const progressDraw = ps
    ? progressCode + generateProgressDraw(field, ps, textCenterY, resolvedFont.height)
    : "";
  const body = `${progressDecl}${dataCode}`;

  // Sport metrics with showIcon: the icon bitmap stacked above the value,
  // the whole column centred on (x, y) — same geometry as the editor.
  if (sport && stack) {
    const m = stack;
    return `    // ─── Field: ${field.type} (id: ${commentSafe(field.id)}) ─────────────────
    function drawField${index}(dc) {${body}
${bgShape}${progressDraw}
        // ${sport} icon (${m.iconSize}px) above the value
        dc.drawBitmap(${field.x - Math.round(m.iconSize / 2)}, ${field.y + m.iconTop}, sportIcon${index});
        dc.setColor(${color}, Gfx.COLOR_TRANSPARENT);
        dc.drawText(${field.x}, ${field.y + m.textCenter}, ${font}, timeValue, Gfx.TEXT_JUSTIFY_CENTER | Gfx.TEXT_JUSTIFY_VCENTER);
    }`;
  }

  // Icon beside the value: icon + gap + text form one row, aligned like the
  // editor (centred on x, or from the box edge for left/right). The text
  // width is only known at runtime, so the row is laid out there.
  const iconKey = fieldIconOf(field);
  if (iconKey) {
    const { size, gap } = inlineIconMetrics(resolvedFont.height);
    const iconY = field.y - Math.round(size / 2);
    const left = "Gfx.TEXT_JUSTIFY_LEFT | Gfx.TEXT_JUSTIFY_VCENTER";
    const right = "Gfx.TEXT_JUSTIFY_RIGHT | Gfx.TEXT_JUSTIFY_VCENTER";
    let row: string;
    if (anchor.justify.startsWith("Gfx.TEXT_JUSTIFY_LEFT")) {
      row = `        dc.drawBitmap(${anchor.x}, ${iconY}, fieldIcon${index});
        dc.setColor(${color}, Gfx.COLOR_TRANSPARENT);
        dc.drawText(${anchor.x + size + gap}, ${field.y}, ${font}, timeValue, ${left});`;
    } else if (anchor.justify.startsWith("Gfx.TEXT_JUSTIFY_RIGHT")) {
      row = `        var textW = dc.getTextWidthInPixels(timeValue, ${font});
        dc.drawBitmap(${anchor.x - size - gap} - textW, ${iconY}, fieldIcon${index});
        dc.setColor(${color}, Gfx.COLOR_TRANSPARENT);
        dc.drawText(${anchor.x}, ${field.y}, ${font}, timeValue, ${right});`;
    } else {
      row = `        var textW = dc.getTextWidthInPixels(timeValue, ${font});
        var rowLeft = ${anchor.x} - (${size + gap} + textW) / 2;
        dc.drawBitmap(rowLeft, ${iconY}, fieldIcon${index});
        dc.setColor(${color}, Gfx.COLOR_TRANSPARENT);
        dc.drawText(rowLeft + ${size + gap}, ${field.y}, ${font}, timeValue, ${left});`;
    }
    return `    // ─── Field: ${field.type} (id: ${commentSafe(field.id)}) ─────────────────
    function drawField${index}(dc) {${body}
${bgShape}${progressDraw}
        // ${iconKey} icon (${size}px) beside the value
${row}
    }`;
  }

  return `    // ─── Field: ${field.type} (id: ${commentSafe(field.id)}) ─────────────────
    function drawField${index}(dc) {${body}
${bgShape}${progressDraw}
        dc.setColor(${color}, Gfx.COLOR_TRANSPARENT);
        dc.drawText(${anchor.x}, ${field.y}, ${font}, timeValue, ${anchor.justify});
    }`;
}

// Monkey C that sets progress from a 0-100 value held in `varName`
function percentProgress(varName: string): string {
  return `
        if (${varName} != null) {
            progress = ${varName}.toFloat() / 100;
        }`;
}

function progressStyleOf(field: Field): ProgressStyle | undefined {
  if (!PROGRESS_FIELD_TYPES.has(field.type)) return undefined;
  return (field as { progressStyle?: ProgressStyle }).progressStyle;
}

/**
 * Monkey C drawing a field's progressStyle from `progress` (0..1 or null),
 * with the same geometry as the editor preview: a bar under the text, or an
 * arc/ring centred on the field. `textCenterY` is the text's vertical centre.
 */
function generateProgressDraw(field: Field, ps: ProgressStyle, textCenterY: number, textHeight: number): string {
  const { track, fill } = progressColors(field as never);
  const trackColor = hexToGarmin(track);
  const fillColor = hexToGarmin(fill);
  const x = Math.round(field.x);

  if (ps.shape === "bar") {
    const w = Math.max(1, Math.round(ps.width));
    const h = Math.max(1, Math.round(ps.height));
    const r = Math.min(Math.round(ps.radius ?? h / 2), Math.floor(h / 2));
    const left = x - Math.round(w / 2);
    const top = textCenterY + progressBarTop(textHeight);
    return `
        // Progress bar ${w}x${h} under the value
        dc.setColor(${trackColor}, ${trackColor});
        dc.fillRoundedRectangle(${left}, ${top}, ${w}, ${h}, ${r});
        if (progress != null && progress > 0) {
            var pw = (${w} * (progress > 1 ? 1.0 : progress)).toNumber();
            if (pw > 0) {
                var pr = ${r};
                if (pr * 2 > pw) {
                    pr = pw / 2;
                }
                dc.setColor(${fillColor}, ${fillColor});
                dc.fillRoundedRectangle(${left}, ${top}, pw, ${h}, pr);
            }
        }`;
  }

  // Arc / ring. Editor angles are screen degrees (0 = 3 o'clock, clockwise);
  // Garmin's drawArc counts counter-clockwise, so angles are negated.
  const { start, sweep } = progressSweep(ps);
  const r = Math.max(1, Math.round(ps.radius));
  const pen = Math.max(1, Math.round(ps.thickness));
  const gStart = (((-Math.round(start)) % 360) + 360) % 360;
  const gTrackEnd = (((gStart - Math.round(sweep)) % 360) + 360) % 360;
  const trackDraw =
    sweep >= 360
      ? `dc.drawCircle(${x}, ${Math.round(field.y)}, ${r});`
      : `dc.drawArc(${x}, ${Math.round(field.y)}, ${r}, Gfx.ARC_CLOCKWISE, ${gStart}, ${gTrackEnd});`;
  return `
        // Progress ${ps.shape}: r=${r}, ${pen}px, ${Math.round(sweep)}° clockwise from ${Math.round(start)}°
        if (dc has :setAntiAlias) {
            dc.setAntiAlias(true);
        }
        dc.setPenWidth(${pen});
        dc.setColor(${trackColor}, Gfx.COLOR_TRANSPARENT);
        ${trackDraw}
        if (progress != null && progress > 0) {
            var pSweep = ${Math.round(sweep)} * (progress > 1 ? 1.0 : progress);
            dc.setColor(${fillColor}, Gfx.COLOR_TRANSPARENT);
            if (pSweep >= 359.5) {
                dc.drawCircle(${x}, ${Math.round(field.y)}, ${r});
            } else if (pSweep >= 1) {
                var gEnd = (${gStart} - pSweep).toNumber();
                while (gEnd < 0) {
                    gEnd += 360;
                }
                dc.drawArc(${x}, ${Math.round(field.y)}, ${r}, Gfx.ARC_CLOCKWISE, ${gStart}, gEnd);
            }
        }
        dc.setPenWidth(1);`;
}

function generateBackgroundShape(field: Field): string {
  const shape = field.style.backgroundShape;
  const bgColor = field.style.backgroundColor
    ? hexToGarmin(field.style.backgroundColor)
    : "Gfx.COLOR_BLACK";

  if (shape === "pill" || shape === "roundedRect") {
    const w = field.width ?? 80;
    const h = field.height ?? 30;
    const r = shape === "pill" ? Math.floor(h / 2) : 8;
    return `
            // Background shape: ${shape}
            dc.setColor(${bgColor}, ${bgColor});
            dc.fillRoundedRectangle(${field.x} - ${Math.floor(w / 2)}, ${field.y} - ${Math.floor(h / 2)}, ${w}, ${h}, ${r});`;
  }
  if (shape === "circle") {
    const r = Math.floor((field.width ?? 40) / 2);
    return `
            // Background shape: circle
            dc.setColor(${bgColor}, ${bgColor});
            dc.fillCircle(${field.x}, ${field.y}, ${r});`;
  }
  return "";
}

// Generate monkey.jungle — the Connect IQ project file. Uses the default
// source path (source/) and resource path (resources/).
export function generateJungle(): string {
  return `# monkey.jungle — Generated by FaceForge
project.manifest = manifest.xml
`;
}

// Generate manifest.xml
export function generateManifest(config: LayoutConfig): string {
  const deviceId = DEVICE_MAP[config.device.id] || config.device.id;
  const appId = resolveAppId(config);
  // Note: ActivityMonitor, Weather, Time and System need no permission.
  // UserProfile and SensorHistory are gated by the manifest, and reading
  // Garmin complications (weekly run/bike distance) needs ComplicationSubscriber.
  const complicationPermission = usesComplications(config)
    ? `\n            <iq:uses-permission id="ComplicationSubscriber"/>`
    : "";
  return `<?xml version="1.0"?>
<!-- manifest.xml — Generated by FaceForge for ${config.device.id} -->
<iq:manifest xmlns:iq="http://www.garmin.com/xml/connectiq" version="3">
    <iq:application
        entry="WatchFaceApp"
        id="${appId}"
        launcherIcon="@Drawables.LauncherIcon"
        minApiLevel="4.0.0"
        name="@Strings.AppName"
        type="watchface"
        version="1.0.0">
        <iq:products>
            <iq:product id="${deviceId}"/>
        </iq:products>
        <iq:permissions>
            <iq:uses-permission id="UserProfile"/>
            <iq:uses-permission id="SensorHistory"/>${complicationPermission}
        </iq:permissions>
        <iq:languages>
            <iq:language>eng</iq:language>
        </iq:languages>
    </iq:application>
</iq:manifest>`;
}

// Generate resources/layouts/layout.xml
// Note: Garmin built-in fonts (Gfx.FONT_*) are compile-time constants and require
// NO XML resource declaration. Custom fonts would need a separate fonts.xml with
// actual .fnt files. This file is a valid (empty) resources stub.
export function generateLayoutXml(config: LayoutConfig): string {
  const usedFonts = new Set<string>();
  drawOrder(config).forEach((f) => usedFonts.add(fieldFont(config, f).constant));

  const fontComment = Array.from(usedFonts)
    .map((gfxFont) => `    ${gfxFont}`)
    .join("\n");

  return `<?xml version="1.0"?>
<!-- resources/layouts/layout.xml — Generated by FaceForge -->
<!--
  Built-in Garmin font constants referenced in WatchFace.mc
  (these are SDK constants, not file resources — no XML declaration needed):
${fontComment}
-->
<resources>
</resources>`;
}

// Generate resources/strings/strings.xml
// Custom text fields are inlined as string literals in WatchFace.mc, so only
// the app name lives here. The resource compiler rejects '&' in the app name
// (even as &amp;) and backslash escapes in strings, so those are replaced.
export function generateStringsXml(config: LayoutConfig): string {
  const appName = appDisplayName(config)
    .replace(/&/g, "and")
    .replace(/[<>"'\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  return `<?xml version="1.0"?>
<!-- resources/strings/strings.xml — Generated by FaceForge -->
<resources>
    <string id="AppName">${escapeXml(appName || "FaceForge Watch Face")}</string>
</resources>`;
}

// Every file of a complete Connect IQ project, keyed by its path relative to
// the project root. Single source of truth for the .zip export and for the
// server-side compile, so both always ship the same project.
export function generateProjectFiles(config: LayoutConfig): Record<string, Uint8Array> {
  return {
    "monkey.jungle": strToU8(generateJungle()),
    "manifest.xml": strToU8(generateManifest(config)),
    "source/WatchFace.mc": strToU8(generateWatchFaceMc(config)),
    "source/WatchFaceApp.mc": strToU8(generateAppMc(config)),
    "resources/layouts/layout.xml": strToU8(generateLayoutXml(config)),
    "resources/strings/strings.xml": strToU8(generateStringsXml(config)),
    "resources/drawables/drawables.xml": strToU8(generateDrawablesXml(config)),
    "resources/drawables/launcher_icon.png": generateLauncherIconPng(config),
    ...generateSportIconFiles(config),
    ...generateFieldIconFiles(config),
    ...backgroundImageFiles(config),
  };
}

router.post("/generate", async (req: Request, res: Response) => {
  try {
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

    const safeName = config.meta.name
      .replace(/[^a-z0-9_\-]/gi, "_")
      .toLowerCase();

    const zipped = zipSync(generateProjectFiles(config));

    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeName}_watchface.zip"`
    );
    res.end(Buffer.from(zipped));
  } catch (err) {
    if (err instanceof ZodError) {
      res.status(400).json({ error: "Validation failed", details: err.issues });
      return;
    }
    console.error("Generate error:", err);
    if (!res.headersSent) {
      res.status(500).json({ error: "Internal server error" });
    }
  }
});

export default router;
