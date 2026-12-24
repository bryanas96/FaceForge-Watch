// Core types come from the shared @workspace/api-zod package (lib/api-zod/src/layoutConfig.ts).
// Frontend-specific helpers (DEVICES, FIELD_PLACEHOLDER, FIELD_CATEGORIES, createDefaultField)
// live here and import from that shared location.

export type {
  LayoutConfig,
  Field,
  FieldStyle,
  Background,
  BackgroundImage,
  ProgressStyle,
  DeviceId,
  Sport,
} from "@workspace/api-zod";

export {
  LayoutConfigSchema,
  FieldSchema,
  FieldStyleSchema,
  ProgressStyleSchema,
  BackgroundSchema,
} from "@workspace/api-zod";

import type { Field, DeviceId, LayoutConfig, ProgressStyle } from "@workspace/api-zod";
import { DEVICE_SPECS } from "@workspace/api-zod";

export {
  DEVICE_SPECS,
  resolveGarminFont,
  isNumericOnlyField,
  sportStackMetrics,
  SPORT_ICONS,
  SPORT_ICON_STROKE,
  SPORT_ICON_STROKES,
  PROGRESS_FIELD_TYPES,
  PROGRESS_PREVIEW_FRACTION,
  progressBarTop,
  progressSweep,
  progressColors,
  backgroundImageBox,
  pngDataUrlSize,
  BackgroundImageSchema,
  FIELD_ICON_SHAPES,
  FIELD_ICON_STROKE,
  FILLED_FIELD_ICONS,
  fieldIconKey,
  inlineIconMetrics,
} from "@workspace/api-zod";
export type { IconSport, ResolvedFont } from "@workspace/api-zod";

export interface BaseField {
  id: string;
  type: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  zIndex: number;
  visible: boolean;
  style: {
    fontSize: number;
    fontWeight: "normal" | "bold";
    fontFamily?: string;
    color: string;
    align: "left" | "center" | "right";
    opacity?: number;
    padding?: number;
    backgroundShape?: "none" | "circle" | "pill" | "roundedRect";
    backgroundColor?: string;
    borderColor?: string;
    borderWidth?: number;
    prefix?: string;
    suffix?: string;
  };
}

// Real screen sizes, measured in the Connect IQ simulator (see
// lib/api-zod/src/garminDevices.ts, shared with the code generator)
export const DEVICES: Record<
  DeviceId,
  { label: string; shape: "round" | "square"; width: number; height: number }
> = Object.fromEntries(
  Object.entries(DEVICE_SPECS).map(([id, s]) => [
    id,
    { label: s.label, shape: s.shape, width: s.width, height: s.height },
  ]),
) as Record<DeviceId, { label: string; shape: "round" | "square"; width: number; height: number }>;

/**
 * Move a layout to another device: positions, sizes and font sizes scale with
 * the screen, so the design keeps its proportions instead of falling off the
 * edge (or bunching in a corner) on a different resolution.
 */
export function retargetLayout(config: LayoutConfig, deviceId: DeviceId): LayoutConfig {
  const d = DEVICES[deviceId];
  const k = d.width / config.device.width;
  const s = (v: number) => Math.round(v * k);
  const fields = config.fields.map((f) => {
    const out = {
      ...f,
      x: s(f.x),
      y: s(f.y),
      width: f.width !== undefined ? s(f.width) : undefined,
      height: f.height !== undefined ? s(f.height) : undefined,
      style: { ...f.style, fontSize: Math.max(6, s(f.style.fontSize)) },
    } as Field & { progressStyle?: ProgressStyle };
    const ps = out.progressStyle;
    if (ps) {
      out.progressStyle =
        ps.shape === "bar"
          ? { ...ps, width: s(ps.width), height: s(ps.height), radius: ps.radius !== undefined ? s(ps.radius) : undefined }
          : { ...ps, radius: s(ps.radius), thickness: s(ps.thickness) };
    }
    return out as Field;
  });
  return {
    ...config,
    device: { id: deviceId, shape: d.shape, width: d.width, height: d.height },
    fields,
  };
}

/** Text the editor previews for a field (mirrors what the watch shows). */
export function fieldPlaceholder(field: Field): string {
  if (field.type === "WEEKLY_DISTANCE") {
    // "all" has no data source on the watch and shows "--"
    if (field.sport === "all") return "--";
    const sample = field.sport === "swim" ? 2.4 : field.sport === "bike" ? 96.5 : 42.3;
    const value = field.unit === "m" || field.unit === "yd" ? String(Math.round(sample * 1000)) : sample.toFixed(1);
    return field.showUnit === false ? value : `${value} ${field.unit}`;
  }
  return FIELD_PLACEHOLDER[field.type] ?? field.type;
}

export const FIELD_PLACEHOLDER: Record<string, string> = {
  TIME: "10:24",
  DATE: "WED 21 MAY",
  HEART_RATE: "72 bpm",
  STEPS: "8,432",
  CALORIES: "1,847 kcal",
  BATTERY: "82%",
  BODY_BATTERY: "65",
  WEEKLY_DISTANCE: "42.3 km",
  WEEKLY_DURATION: "3h 47m",
  WEEKLY_GOAL: "68%",
  WEATHER: "22°C",
  SUNRISE: "05:47",
  RECOVERY_TIME: "14h",
  VO2MAX: "52",
  TRAINING_LOAD: "285",
  TRAINING_STATUS: "Productive",
  HRV: "58 ms",
  SPO2: "98%",
  STRESS: "32",
  COUNTDOWN: "48d",
  CUSTOM_TEXT: "TEXT",
  FLOORS: "12",
  INTENSITY_MINUTES: "187 min",
  ALARM: "07:00",
  TEMPERATURE: "22°C",
  UV_INDEX: "UV 5",
  HUMIDITY: "65%",
  NOTIFICATIONS: "3",
  BLUETOOTH: "BT",
  DO_NOT_DISTURB: "DND",
  SLEEP_SCORE: "78",
  RESPIRATION_RATE: "14 rpm",
};

export const FIELD_CATEGORIES = [
  {
    label: "Time & Date",
    fields: [
      { type: "TIME", label: "Time" },
      { type: "DATE", label: "Date" },
      { type: "ALARM", label: "Alarm" },
      { type: "SUNRISE", label: "Sunrise / Sunset" },
    ],
  },
  {
    label: "Health",
    fields: [
      { type: "HEART_RATE", label: "Heart Rate" },
      { type: "HRV", label: "HRV" },
      { type: "SPO2", label: "SpO2" },
      { type: "STRESS", label: "Stress" },
      { type: "BODY_BATTERY", label: "Body Battery" },
      { type: "RESPIRATION_RATE", label: "Respiration Rate" },
      { type: "SLEEP_SCORE", label: "Sleep Score" },
    ],
  },
  {
    label: "Fitness",
    fields: [
      { type: "STEPS", label: "Steps" },
      { type: "CALORIES", label: "Calories" },
      { type: "FLOORS", label: "Floors" },
      { type: "INTENSITY_MINUTES", label: "Intensity Minutes" },
      { type: "VO2MAX", label: "VO2 Max" },
      { type: "RECOVERY_TIME", label: "Recovery Time" },
      { type: "TRAINING_STATUS", label: "Training Status" },
      { type: "TRAINING_LOAD", label: "Training Load" },
    ],
  },
  {
    label: "Activity Metrics",
    fields: [
      { type: "WEEKLY_DISTANCE", label: "Weekly Distance" },
      { type: "WEEKLY_DURATION", label: "Weekly Duration" },
      { type: "WEEKLY_GOAL", label: "Weekly Goal" },
      { type: "COUNTDOWN", label: "Race Countdown" },
    ],
  },
  {
    label: "Environment",
    fields: [
      { type: "WEATHER", label: "Weather" },
      { type: "TEMPERATURE", label: "Temperature" },
      { type: "UV_INDEX", label: "UV Index" },
      { type: "HUMIDITY", label: "Humidity" },
    ],
  },
  {
    label: "Device",
    fields: [
      { type: "BATTERY", label: "Battery" },
      { type: "NOTIFICATIONS", label: "Notifications" },
      { type: "BLUETOOTH", label: "Bluetooth" },
      { type: "DO_NOT_DISTURB", label: "Do Not Disturb" },
    ],
  },
  {
    label: "Custom",
    fields: [{ type: "CUSTOM_TEXT", label: "Custom Text" }],
  },
];

export function createDefaultField(type: string): Field {
  const base: BaseField = {
    id: `field_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type,
    x: 130,
    y: 130,
    zIndex: 1,
    visible: true,
    style: {
      fontSize: 20,
      fontWeight: "bold",
      color: "#FFFFFF",
      align: "center",
    },
  };

  switch (type) {
    case "TIME":
      return { ...base, type: "TIME", format: "24h", showSeconds: false } as Field;
    case "DATE":
      return { ...base, type: "DATE", format: "ddd DD MMM" } as Field;
    case "HEART_RATE":
      return { ...base, type: "HEART_RATE", showZone: false } as Field;
    case "STEPS":
      return { ...base, type: "STEPS", showGoal: false } as Field;
    case "CALORIES":
      return { ...base, type: "CALORIES" } as Field;
    case "BATTERY":
      return { ...base, type: "BATTERY", displayAs: "percent" } as Field;
    case "BODY_BATTERY":
      return { ...base, type: "BODY_BATTERY" } as Field;
    case "WEEKLY_DISTANCE":
      return {
        ...base,
        type: "WEEKLY_DISTANCE",
        sport: "run",
        unit: "km",
        showIcon: false,
      } as Field;
    case "WEEKLY_DURATION":
      return {
        ...base,
        type: "WEEKLY_DURATION",
        sport: "run",
        format: "hm",
      } as Field;
    case "WEEKLY_GOAL":
      return {
        ...base,
        type: "WEEKLY_GOAL",
        sport: "run",
        metric: "distance",
        goal: 50,
        unit: "km",
        progressStyle: { shape: "arc", radius: 30, thickness: 6, startAngle: 0, endAngle: 360 },
        colors: { background: "#333333", fill: "#4ADE80", text: "#FFFFFF" },
      } as Field;
    case "WEATHER":
      return {
        ...base,
        type: "WEATHER",
        show: ["temp"],
        unit: "C",
      } as Field;
    case "SUNRISE":
      return { ...base, type: "SUNRISE", show: "sunrise" } as Field;
    case "RECOVERY_TIME":
      return { ...base, type: "RECOVERY_TIME" } as Field;
    case "VO2MAX":
      return { ...base, type: "VO2MAX", sport: "run" } as Field;
    case "TRAINING_LOAD":
      return { ...base, type: "TRAINING_LOAD" } as Field;
    case "TRAINING_STATUS":
      return { ...base, type: "TRAINING_STATUS" } as Field;
    case "HRV":
      return { ...base, type: "HRV" } as Field;
    case "SPO2":
      return { ...base, type: "SPO2" } as Field;
    case "STRESS":
      return { ...base, type: "STRESS" } as Field;
    case "COUNTDOWN":
      return {
        ...base,
        type: "COUNTDOWN",
        targetDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
          .toISOString()
          .split("T")[0],
        label: "Event",
        format: "days",
      } as Field;
    case "CUSTOM_TEXT":
      return { ...base, type: "CUSTOM_TEXT", text: "NEVER STOP" } as Field;
    case "FLOORS":
      return { ...base, type: "FLOORS" } as Field;
    case "INTENSITY_MINUTES":
      return { ...base, type: "INTENSITY_MINUTES" } as Field;
    case "ALARM":
      return { ...base, type: "ALARM" } as Field;
    case "TEMPERATURE":
      return { ...base, type: "TEMPERATURE", unit: "C" } as Field;
    case "UV_INDEX":
      return { ...base, type: "UV_INDEX" } as Field;
    case "HUMIDITY":
      return { ...base, type: "HUMIDITY" } as Field;
    case "NOTIFICATIONS":
      return { ...base, type: "NOTIFICATIONS" } as Field;
    case "BLUETOOTH":
      return { ...base, type: "BLUETOOTH" } as Field;
    case "DO_NOT_DISTURB":
      return { ...base, type: "DO_NOT_DISTURB" } as Field;
    case "SLEEP_SCORE":
      return { ...base, type: "SLEEP_SCORE" } as Field;
    case "RESPIRATION_RATE":
      return { ...base, type: "RESPIRATION_RATE" } as Field;
    default:
      return base as unknown as Field;
  }
}
