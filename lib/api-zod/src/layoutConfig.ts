import { z } from "zod";

// ── Building blocks ───────────────────────────────────────────────────────────
// Every value in a layout ends up inside generated Monkey C source or XML.
// These primitives keep that safe: colours are exactly #RRGGBB (they become
// 0xRRGGBB literals), text has no control characters (a newline would end a
// `//` comment and turn the rest into code), numbers are finite and bounded
// (no 1e21 / NaN literals), and ids are plain identifiers.

const CONTROL_CHARS = /[\u0000-\u001f\u007f\u2028\u2029]/;
// Same, but allowing "\n" for multi-line custom text
const CONTROL_CHARS_EXCEPT_NEWLINE = /[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]/;

export const HexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Expected a colour in #RRGGBB form");

/** Single-line text, at most `max` characters, no control characters */
export function safeText(max: number) {
  return z
    .string()
    .max(max)
    .refine((s) => !CONTROL_CHARS.test(s), "Must not contain line breaks or control characters");
}

/** Multi-line text: like safeText but "\n" is allowed */
function safeMultilineText(max: number) {
  return z
    .string()
    .max(max)
    .refine((s) => !CONTROL_CHARS_EXCEPT_NEWLINE.test(s), "Must not contain control characters");
}

// Screen coordinates: the largest supported screen is 454 px; allow some
// room off-screen but nothing absurd.
const Coord = z.number().finite().min(-1000).max(2000);
const Size = z.number().finite().min(0).max(2000);
const Angle = z.number().finite().min(-3600).max(3600);

const FieldIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,64}$/, "Field id must be 1–64 letters, digits, '_' or '-'");

const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected a date as YYYY-MM-DD")
  .refine((s) => {
    const [y, m, d] = s.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }, "Not a valid calendar date");

export const FieldStyleSchema = z.object({
  fontSize: z.number().finite().min(4).max(300),
  fontWeight: z.enum(["normal", "bold"]),
  fontFamily: safeText(64).optional(),
  color: HexColorSchema,
  align: z.enum(["left", "center", "right"]),
  opacity: z.number().min(0).max(100).optional(),
  padding: Size.optional(),
  backgroundShape: z.enum(["none", "circle", "pill", "roundedRect"]).optional(),
  backgroundColor: HexColorSchema.optional(),
  borderColor: HexColorSchema.optional(),
  borderWidth: Size.optional(),
  prefix: safeText(16).optional(),
  suffix: safeText(16).optional(),
});

export const ProgressStyleSchema = z.union([
  z.object({
    shape: z.literal("bar"),
    width: Size,
    height: Size,
    radius: Size.optional(),
  }),
  z.object({
    shape: z.literal("arc"),
    radius: Size,
    thickness: Size,
    startAngle: Angle,
    endAngle: Angle,
  }),
  z.object({
    shape: z.literal("ring"),
    radius: Size,
    thickness: Size,
  }),
]);

const BaseFieldSchema = z.object({
  id: FieldIdSchema,
  x: Coord,
  y: Coord,
  width: Size.optional(),
  height: Size.optional(),
  zIndex: z.number().finite().min(-10000).max(10000),
  visible: z.boolean(),
  showIcon: z.boolean().optional(),
  style: FieldStyleSchema,
});

const SportSchema = z.enum(["run", "bike", "swim", "hike", "ski", "all"]);

const TimeFieldSchema = BaseFieldSchema.extend({
  type: z.literal("TIME"),
  format: z.enum(["12h", "24h"]),
  showSeconds: z.boolean(),
});

const DateFieldSchema = BaseFieldSchema.extend({
  type: z.literal("DATE"),
  format: safeText(20),
});

const HeartRateFieldSchema = BaseFieldSchema.extend({
  type: z.literal("HEART_RATE"),
  showZone: z.boolean(),
  zoneColors: z.array(HexColorSchema).max(10).optional(),
});

const StepsFieldSchema = BaseFieldSchema.extend({
  type: z.literal("STEPS"),
  showGoal: z.boolean(),
});

const CaloriesFieldSchema = BaseFieldSchema.extend({
  type: z.literal("CALORIES"),
});

const BatteryFieldSchema = BaseFieldSchema.extend({
  type: z.literal("BATTERY"),
  displayAs: z.enum(["percent", "icon", "both"]),
  lowThresholdColor: HexColorSchema.optional(),
});

const BodyBatteryFieldSchema = BaseFieldSchema.extend({
  type: z.literal("BODY_BATTERY"),
  progressStyle: ProgressStyleSchema.optional(),
});

const WeeklyDistanceFieldSchema = BaseFieldSchema.extend({
  type: z.literal("WEEKLY_DISTANCE"),
  sport: SportSchema,
  unit: z.enum(["km", "mi", "m", "yd"]),
  // Append the unit after the value ("42.3 km"); off gives just "42.3"
  showUnit: z.boolean().optional(),
  showIcon: z.boolean(),
  progressStyle: ProgressStyleSchema.optional(),
  goal: z.number().finite().min(0).max(1000000).optional(),
  goalColor: HexColorSchema.optional(),
});

const WeeklyDurationFieldSchema = BaseFieldSchema.extend({
  type: z.literal("WEEKLY_DURATION"),
  sport: SportSchema,
  format: z.enum(["hm", "minutes"]),
});

const WeeklyGoalFieldSchema = BaseFieldSchema.extend({
  type: z.literal("WEEKLY_GOAL"),
  sport: SportSchema,
  metric: z.enum(["distance", "duration", "calories"]),
  goal: z.number().finite().min(0).max(1000000),
  unit: safeText(10),
  progressStyle: ProgressStyleSchema,
  colors: z.object({
    background: HexColorSchema,
    fill: HexColorSchema,
    text: HexColorSchema,
  }),
});

const WeatherFieldSchema = BaseFieldSchema.extend({
  type: z.literal("WEATHER"),
  show: z.array(z.enum(["icon", "temp", "humidity", "uvIndex", "condition"])),
  unit: z.enum(["C", "F"]),
});

const SunriseFieldSchema = BaseFieldSchema.extend({
  type: z.literal("SUNRISE"),
  show: z.enum(["sunrise", "sunset", "both"]),
});

const RecoveryTimeFieldSchema = BaseFieldSchema.extend({
  type: z.literal("RECOVERY_TIME"),
});

const Vo2MaxFieldSchema = BaseFieldSchema.extend({
  type: z.literal("VO2MAX"),
  sport: z.enum(["run", "bike"]),
});

const TrainingLoadFieldSchema = BaseFieldSchema.extend({
  type: z.literal("TRAINING_LOAD"),
  progressStyle: ProgressStyleSchema.optional(),
});

const TrainingStatusFieldSchema = BaseFieldSchema.extend({
  type: z.literal("TRAINING_STATUS"),
});

const HrvFieldSchema = BaseFieldSchema.extend({
  type: z.literal("HRV"),
});

const Spo2FieldSchema = BaseFieldSchema.extend({
  type: z.literal("SPO2"),
});

const StressFieldSchema = BaseFieldSchema.extend({
  type: z.literal("STRESS"),
  progressStyle: ProgressStyleSchema.optional(),
});

const CountdownFieldSchema = BaseFieldSchema.extend({
  type: z.literal("COUNTDOWN"),
  targetDate: IsoDateSchema,
  label: safeText(32),
  format: z.enum(["days", "weeks", "daysAndHours"]),
});

const CustomTextFieldSchema = BaseFieldSchema.extend({
  type: z.literal("CUSTOM_TEXT"),
  text: safeMultilineText(120),
});

const FloorsFieldSchema = BaseFieldSchema.extend({
  type: z.literal("FLOORS"),
});

const IntensityMinutesFieldSchema = BaseFieldSchema.extend({
  type: z.literal("INTENSITY_MINUTES"),
  progressStyle: ProgressStyleSchema.optional(),
});

const AlarmFieldSchema = BaseFieldSchema.extend({
  type: z.literal("ALARM"),
});

const TemperatureFieldSchema = BaseFieldSchema.extend({
  type: z.literal("TEMPERATURE"),
  unit: z.enum(["C", "F"]),
});

const UvIndexFieldSchema = BaseFieldSchema.extend({
  type: z.literal("UV_INDEX"),
});

const HumidityFieldSchema = BaseFieldSchema.extend({
  type: z.literal("HUMIDITY"),
});

const NotificationsFieldSchema = BaseFieldSchema.extend({
  type: z.literal("NOTIFICATIONS"),
});

const BluetoothFieldSchema = BaseFieldSchema.extend({
  type: z.literal("BLUETOOTH"),
});

const DoNotDisturbFieldSchema = BaseFieldSchema.extend({
  type: z.literal("DO_NOT_DISTURB"),
});

const SleepScoreFieldSchema = BaseFieldSchema.extend({
  type: z.literal("SLEEP_SCORE"),
  progressStyle: ProgressStyleSchema.optional(),
});

const RespirationRateFieldSchema = BaseFieldSchema.extend({
  type: z.literal("RESPIRATION_RATE"),
});

export const FieldSchema = z.discriminatedUnion("type", [
  TimeFieldSchema,
  DateFieldSchema,
  HeartRateFieldSchema,
  StepsFieldSchema,
  CaloriesFieldSchema,
  BatteryFieldSchema,
  BodyBatteryFieldSchema,
  WeeklyDistanceFieldSchema,
  WeeklyDurationFieldSchema,
  WeeklyGoalFieldSchema,
  WeatherFieldSchema,
  SunriseFieldSchema,
  RecoveryTimeFieldSchema,
  Vo2MaxFieldSchema,
  TrainingLoadFieldSchema,
  TrainingStatusFieldSchema,
  HrvFieldSchema,
  Spo2FieldSchema,
  StressFieldSchema,
  CountdownFieldSchema,
  CustomTextFieldSchema,
  FloorsFieldSchema,
  IntensityMinutesFieldSchema,
  AlarmFieldSchema,
  TemperatureFieldSchema,
  UvIndexFieldSchema,
  HumidityFieldSchema,
  NotificationsFieldSchema,
  BluetoothFieldSchema,
  DoNotDisturbFieldSchema,
  SleepScoreFieldSchema,
  RespirationRateFieldSchema,
]);

export const BackgroundSchema = z.union([
  z.object({ type: z.literal("solid"), color: HexColorSchema }),
  z.object({
    type: z.literal("gradient"),
    colorStart: HexColorSchema,
    colorEnd: HexColorSchema,
    angle: Angle,
  }),
  z.object({ type: z.literal("image"), assetId: safeText(128) }),
]);

// A picture drawn behind every field, on top of the background colour.
// The editor renders `png` from `source` for the selected device: already at
// the final pixel size, flattened onto the background colour, faded by
// `opacity` and, on 64-colour (MIP) screens, reduced to the watch palette. The
// generator ships `png` unchanged, so the editor preview is what the watch
// draws. `source` is kept only so the editor can render it again (other size,
// device or opacity); the generator never reads it.
export const BACKGROUND_IMAGE_MAX_CHARS = 1_400_000;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Decodes whole 4-character groups of base64 (no padding expected). */
function base64Bytes(s: string): number[] | null {
  const out: number[] = [];
  for (let i = 0; i + 4 <= s.length; i += 4) {
    const v = [0, 1, 2, 3].map((k) => BASE64.indexOf(s[i + k]));
    if (v.some((x) => x < 0)) return null;
    out.push((v[0] << 2) | (v[1] >> 4), ((v[1] & 15) << 4) | (v[2] >> 2), ((v[2] & 3) << 6) | v[3]);
  }
  return out;
}

/**
 * Pixel size of a base64 PNG data URL, read from its IHDR chunk, or null when
 * it does not start like a PNG. Pure TS, so it runs in the browser and in Node.
 */
export function pngDataUrlSize(dataUrl: string): { width: number; height: number } | null {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return null;
  const b = base64Bytes(dataUrl.slice(comma + 1, comma + 1 + 32)); // first 24 bytes
  if (!b || b.length < 24) return null;
  if (PNG_SIGNATURE.some((v, i) => b[i] !== v)) return null;
  if (String.fromCharCode(b[12], b[13], b[14], b[15]) !== "IHDR") return null;
  const u32 = (i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  return { width: u32(16), height: u32(20) };
}

// The picture is rendered for one screen (at most 454 px), so anything far
// bigger is not a FaceForge render.
const DataUrlPng = z
  .string()
  .max(BACKGROUND_IMAGE_MAX_CHARS)
  .regex(/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/, "Expected a base64 PNG data URL")
  .refine((s) => {
    const size = pngDataUrlSize(s);
    return !!size && size.width >= 1 && size.height >= 1 && size.width <= 1000 && size.height <= 1000;
  }, "Not a PNG of 1–1000 × 1–1000 px");

const DataUrlImage = z
  .string()
  .max(BACKGROUND_IMAGE_MAX_CHARS)
  .regex(
    /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/,
    "Expected a base64 PNG, JPEG, WebP or SVG data URL",
  );

export const BackgroundImageSchema = z.object({
  name: safeText(64),
  source: DataUrlImage,
  png: DataUrlPng,
  /** Width of the picture, in % of the screen width */
  size: z.number().int().min(5).max(100),
  /** Offset of the picture's centre from the screen centre, in % of the screen */
  offsetX: z.number().int().min(-50).max(50),
  offsetY: z.number().int().min(-50).max(50),
  /** 100 = as is, lower fades it into the background colour */
  opacity: z.number().int().min(5).max(100),
  /** Floyd–Steinberg dithering when reducing to a 64-colour screen (photos) */
  dither: z.boolean(),
});

export const LayoutConfigSchema = z.object({
  version: z.literal("1.0"),
  meta: z.object({
    name: safeText(64),
    author: safeText(64).optional(),
    createdAt: safeText(40),
    presetBase: safeText(40).optional(),
    // Connect IQ application id (UUID). Kept stable per project so that
    // re-exports update the installed face instead of adding a duplicate,
    // and distinct across projects so they don't overwrite each other.
    appId: z.string().uuid().optional(),
  }),
  device: z.object({
    id: z.enum([
      "forerunner165",
      "forerunner255m",
      "forerunner265",
      "forerunner965",
      "fenix7",
      "fenix7s",
      "epix2",
      "venu3",
      "vivoactive5",
    ]),
    shape: z.enum(["round", "square"]),
    width: z.number().int().min(100).max(1000),
    height: z.number().int().min(100).max(1000),
  }),
  display: z.object({
    theme: z.enum(["dark", "light", "amoled"]),
    alwaysOnMode: z.boolean(),
    background: BackgroundSchema,
    backgroundImage: BackgroundImageSchema.optional(),
    accentColor: HexColorSchema.optional(),
  }),
  fields: z.array(FieldSchema).max(64),
});

export type LayoutConfig = z.infer<typeof LayoutConfigSchema>;
export type Field = z.infer<typeof FieldSchema>;
export type ProgressStyle = z.infer<typeof ProgressStyleSchema>;
export type FieldStyle = z.infer<typeof FieldStyleSchema>;
export type Background = z.infer<typeof BackgroundSchema>;
export type BackgroundImage = z.infer<typeof BackgroundImageSchema>;
export type DeviceId = "forerunner165" | "forerunner255m" | "forerunner265" | "forerunner965" | "fenix7" | "fenix7s" | "epix2" | "venu3" | "vivoactive5";
export type Sport = "run" | "bike" | "swim" | "hike" | "ski" | "all";
