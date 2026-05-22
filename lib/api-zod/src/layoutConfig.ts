import { z } from "zod";

export const FieldStyleSchema = z.object({
  fontSize: z.number(),
  fontWeight: z.enum(["normal", "bold"]),
  fontFamily: z.string().optional(),
  color: z.string(),
  align: z.enum(["left", "center", "right"]),
  opacity: z.number().min(0).max(100).optional(),
  padding: z.number().optional(),
  backgroundShape: z.enum(["none", "circle", "pill", "roundedRect"]).optional(),
  backgroundColor: z.string().optional(),
  borderColor: z.string().optional(),
  borderWidth: z.number().optional(),
  prefix: z.string().optional(),
  suffix: z.string().optional(),
});

export const ProgressStyleSchema = z.union([
  z.object({
    shape: z.literal("bar"),
    width: z.number(),
    height: z.number(),
    radius: z.number().optional(),
  }),
  z.object({
    shape: z.literal("arc"),
    radius: z.number(),
    thickness: z.number(),
    startAngle: z.number(),
    endAngle: z.number(),
  }),
  z.object({
    shape: z.literal("ring"),
    radius: z.number(),
    thickness: z.number(),
  }),
]);

const BaseFieldSchema = z.object({
  id: z.string(),
  x: z.number(),
  y: z.number(),
  width: z.number().optional(),
  height: z.number().optional(),
  zIndex: z.number(),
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
  format: z.string(),
});

const HeartRateFieldSchema = BaseFieldSchema.extend({
  type: z.literal("HEART_RATE"),
  showZone: z.boolean(),
  zoneColors: z.array(z.string()).optional(),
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
  lowThresholdColor: z.string().optional(),
});

const BodyBatteryFieldSchema = BaseFieldSchema.extend({
  type: z.literal("BODY_BATTERY"),
  progressStyle: ProgressStyleSchema.optional(),
});

const WeeklyDistanceFieldSchema = BaseFieldSchema.extend({
  type: z.literal("WEEKLY_DISTANCE"),
  sport: SportSchema,
  unit: z.enum(["km", "mi", "m", "yd"]),
  showIcon: z.boolean(),
  progressStyle: ProgressStyleSchema.optional(),
  goal: z.number().optional(),
  goalColor: z.string().optional(),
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
  goal: z.number(),
  unit: z.string(),
  progressStyle: ProgressStyleSchema,
  colors: z.object({
    background: z.string(),
    fill: z.string(),
    text: z.string(),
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
  targetDate: z.string(),
  label: z.string(),
  format: z.enum(["days", "weeks", "daysAndHours"]),
});

const CustomTextFieldSchema = BaseFieldSchema.extend({
  type: z.literal("CUSTOM_TEXT"),
  text: z.string(),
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
  z.object({ type: z.literal("solid"), color: z.string() }),
  z.object({
    type: z.literal("gradient"),
    colorStart: z.string(),
    colorEnd: z.string(),
    angle: z.number(),
  }),
  z.object({ type: z.literal("image"), assetId: z.string() }),
]);

export const LayoutConfigSchema = z.object({
  version: z.literal("1.0"),
  meta: z.object({
    name: z.string(),
    author: z.string().optional(),
    createdAt: z.string(),
    presetBase: z.string().optional(),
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
    width: z.number(),
    height: z.number(),
  }),
  display: z.object({
    theme: z.enum(["dark", "light", "amoled"]),
    alwaysOnMode: z.boolean(),
    background: BackgroundSchema,
    accentColor: z.string().optional(),
  }),
  fields: z.array(FieldSchema),
});

export type LayoutConfig = z.infer<typeof LayoutConfigSchema>;
export type Field = z.infer<typeof FieldSchema>;
export type ProgressStyle = z.infer<typeof ProgressStyleSchema>;
export type FieldStyle = z.infer<typeof FieldStyleSchema>;
export type Background = z.infer<typeof BackgroundSchema>;
export type DeviceId = "forerunner165" | "forerunner255m" | "forerunner265" | "forerunner965" | "fenix7" | "fenix7s" | "epix2" | "venu3" | "vivoactive5";
export type Sport = "run" | "bike" | "swim" | "hike" | "ski" | "all";
