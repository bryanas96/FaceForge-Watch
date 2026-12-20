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
    accentColor: HexColorSchema.optional(),
  }),
  fields: z.array(FieldSchema).max(64),
});

export type LayoutConfig = z.infer<typeof LayoutConfigSchema>;
export type Field = z.infer<typeof FieldSchema>;
export type ProgressStyle = z.infer<typeof ProgressStyleSchema>;
export type FieldStyle = z.infer<typeof FieldStyleSchema>;
export type Background = z.infer<typeof BackgroundSchema>;
export type DeviceId = "forerunner165" | "forerunner255m" | "forerunner265" | "forerunner965" | "fenix7" | "fenix7s" | "epix2" | "venu3" | "vivoactive5";
export type Sport = "run" | "bike" | "swim" | "hike" | "ski" | "all";
