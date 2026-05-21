export type DeviceId =
  | "forerunner165"
  | "forerunner265"
  | "forerunner965"
  | "fenix7"
  | "fenix7s"
  | "epix2"
  | "venu3"
  | "vivoactive5";

export type Sport = "run" | "bike" | "swim" | "hike" | "ski" | "all";

export type ProgressStyle =
  | { shape: "bar"; width: number; height: number; radius?: number }
  | {
      shape: "arc";
      radius: number;
      thickness: number;
      startAngle: number;
      endAngle: number;
    }
  | { shape: "ring"; radius: number; thickness: number };

export interface FieldStyle {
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
}

export interface BaseField {
  id: string;
  type: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  zIndex: number;
  visible: boolean;
  style: FieldStyle;
}

export interface TimeField extends BaseField {
  type: "TIME";
  format: "12h" | "24h";
  showSeconds: boolean;
}

export interface DateField extends BaseField {
  type: "DATE";
  format: string;
}

export interface HeartRateField extends BaseField {
  type: "HEART_RATE";
  showZone: boolean;
  zoneColors?: string[];
}

export interface StepsField extends BaseField {
  type: "STEPS";
  showGoal: boolean;
}

export interface CaloriesField extends BaseField {
  type: "CALORIES";
}

export interface BatteryField extends BaseField {
  type: "BATTERY";
  displayAs: "percent" | "icon" | "both";
  lowThresholdColor?: string;
}

export interface BodyBatteryField extends BaseField {
  type: "BODY_BATTERY";
  progressStyle?: ProgressStyle;
}

export interface WeeklyDistanceField extends BaseField {
  type: "WEEKLY_DISTANCE";
  sport: Sport;
  unit: "km" | "mi" | "m" | "yd";
  showIcon: boolean;
  progressStyle?: ProgressStyle;
  goal?: number;
  goalColor?: string;
}

export interface WeeklyDurationField extends BaseField {
  type: "WEEKLY_DURATION";
  sport: Sport;
  format: "hm" | "minutes";
}

export interface WeeklyGoalField extends BaseField {
  type: "WEEKLY_GOAL";
  sport: Sport;
  metric: "distance" | "duration" | "calories";
  goal: number;
  unit: string;
  progressStyle: ProgressStyle;
  colors: { background: string; fill: string; text: string };
}

export interface WeatherField extends BaseField {
  type: "WEATHER";
  show: ("icon" | "temp" | "humidity" | "uvIndex" | "condition")[];
  unit: "C" | "F";
}

export interface SunriseField extends BaseField {
  type: "SUNRISE";
  show: "sunrise" | "sunset" | "both";
}

export interface RecoveryTimeField extends BaseField {
  type: "RECOVERY_TIME";
}

export interface Vo2MaxField extends BaseField {
  type: "VO2MAX";
  sport: "run" | "bike";
}

export interface TrainingLoadField extends BaseField {
  type: "TRAINING_LOAD";
  progressStyle?: ProgressStyle;
}

export interface TrainingStatusField extends BaseField {
  type: "TRAINING_STATUS";
}

export interface HrvField extends BaseField {
  type: "HRV";
}

export interface Spo2Field extends BaseField {
  type: "SPO2";
}

export interface StressField extends BaseField {
  type: "STRESS";
  progressStyle?: ProgressStyle;
}

export interface CountdownField extends BaseField {
  type: "COUNTDOWN";
  targetDate: string;
  label: string;
  format: "days" | "weeks" | "daysAndHours";
}

export interface CustomTextField extends BaseField {
  type: "CUSTOM_TEXT";
  text: string;
}

export interface FloorsField extends BaseField {
  type: "FLOORS";
}

export interface IntensityMinutesField extends BaseField {
  type: "INTENSITY_MINUTES";
  progressStyle?: ProgressStyle;
}

export interface AlarmField extends BaseField {
  type: "ALARM";
}

export interface TemperatureField extends BaseField {
  type: "TEMPERATURE";
  unit: "C" | "F";
}

export interface UvIndexField extends BaseField {
  type: "UV_INDEX";
}

export interface HumidityField extends BaseField {
  type: "HUMIDITY";
}

export interface NotificationsField extends BaseField {
  type: "NOTIFICATIONS";
}

export interface BluetoothField extends BaseField {
  type: "BLUETOOTH";
}

export interface DoNotDisturbField extends BaseField {
  type: "DO_NOT_DISTURB";
}

export interface SleepScoreField extends BaseField {
  type: "SLEEP_SCORE";
  progressStyle?: ProgressStyle;
}

export interface RespirationRateField extends BaseField {
  type: "RESPIRATION_RATE";
}

export type Field =
  | TimeField
  | DateField
  | HeartRateField
  | StepsField
  | CaloriesField
  | BatteryField
  | BodyBatteryField
  | WeeklyDistanceField
  | WeeklyDurationField
  | WeeklyGoalField
  | WeatherField
  | SunriseField
  | RecoveryTimeField
  | Vo2MaxField
  | TrainingLoadField
  | TrainingStatusField
  | HrvField
  | Spo2Field
  | StressField
  | CountdownField
  | CustomTextField
  | FloorsField
  | IntensityMinutesField
  | AlarmField
  | TemperatureField
  | UvIndexField
  | HumidityField
  | NotificationsField
  | BluetoothField
  | DoNotDisturbField
  | SleepScoreField
  | RespirationRateField;

export type Background =
  | { type: "solid"; color: string }
  | { type: "gradient"; colorStart: string; colorEnd: string; angle: number }
  | { type: "image"; assetId: string };

export interface LayoutConfig {
  version: "1.0";
  meta: {
    name: string;
    author?: string;
    createdAt: string;
    presetBase?: string;
  };
  device: {
    id: DeviceId;
    shape: "round" | "square";
    width: number;
    height: number;
  };
  display: {
    theme: "dark" | "light" | "amoled";
    alwaysOnMode: boolean;
    background: Background;
  };
  fields: Field[];
}

export const DEVICES: Record<
  DeviceId,
  { label: string; shape: "round" | "square"; width: number; height: number }
> = {
  forerunner165: { label: "Forerunner 165", shape: "round", width: 227, height: 227 },
  forerunner265: { label: "Forerunner 265", shape: "round", width: 260, height: 260 },
  forerunner965: { label: "Forerunner 965", shape: "round", width: 260, height: 260 },
  fenix7: { label: "Fenix 7", shape: "round", width: 260, height: 260 },
  fenix7s: { label: "Fenix 7S", shape: "round", width: 240, height: 240 },
  epix2: { label: "Epix Gen 2", shape: "round", width: 390, height: 390 },
  venu3: { label: "Venu 3", shape: "round", width: 454, height: 454 },
  vivoactive5: { label: "Vivoactive 5", shape: "square", width: 390, height: 390 },
};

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
      return { ...base, type: "TIME", format: "24h", showSeconds: false } as TimeField;
    case "DATE":
      return { ...base, type: "DATE", format: "ddd DD MMM" } as DateField;
    case "HEART_RATE":
      return { ...base, type: "HEART_RATE", showZone: false } as HeartRateField;
    case "STEPS":
      return { ...base, type: "STEPS", showGoal: false } as StepsField;
    case "CALORIES":
      return { ...base, type: "CALORIES" } as CaloriesField;
    case "BATTERY":
      return { ...base, type: "BATTERY", displayAs: "percent" } as BatteryField;
    case "BODY_BATTERY":
      return { ...base, type: "BODY_BATTERY" } as BodyBatteryField;
    case "WEEKLY_DISTANCE":
      return {
        ...base,
        type: "WEEKLY_DISTANCE",
        sport: "run",
        unit: "km",
        showIcon: false,
      } as WeeklyDistanceField;
    case "WEEKLY_DURATION":
      return {
        ...base,
        type: "WEEKLY_DURATION",
        sport: "run",
        format: "hm",
      } as WeeklyDurationField;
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
      } as WeeklyGoalField;
    case "WEATHER":
      return {
        ...base,
        type: "WEATHER",
        show: ["temp"],
        unit: "C",
      } as WeatherField;
    case "SUNRISE":
      return { ...base, type: "SUNRISE", show: "sunrise" } as SunriseField;
    case "RECOVERY_TIME":
      return { ...base, type: "RECOVERY_TIME" } as RecoveryTimeField;
    case "VO2MAX":
      return { ...base, type: "VO2MAX", sport: "run" } as Vo2MaxField;
    case "TRAINING_LOAD":
      return { ...base, type: "TRAINING_LOAD" } as TrainingLoadField;
    case "TRAINING_STATUS":
      return { ...base, type: "TRAINING_STATUS" } as TrainingStatusField;
    case "HRV":
      return { ...base, type: "HRV" } as HrvField;
    case "SPO2":
      return { ...base, type: "SPO2" } as Spo2Field;
    case "STRESS":
      return { ...base, type: "STRESS" } as StressField;
    case "COUNTDOWN":
      return {
        ...base,
        type: "COUNTDOWN",
        targetDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
          .toISOString()
          .split("T")[0],
        label: "Event",
        format: "days",
      } as CountdownField;
    case "CUSTOM_TEXT":
      return { ...base, type: "CUSTOM_TEXT", text: "NEVER STOP" } as CustomTextField;
    case "FLOORS":
      return { ...base, type: "FLOORS" } as FloorsField;
    case "INTENSITY_MINUTES":
      return { ...base, type: "INTENSITY_MINUTES" } as IntensityMinutesField;
    case "ALARM":
      return { ...base, type: "ALARM" } as AlarmField;
    case "TEMPERATURE":
      return { ...base, type: "TEMPERATURE", unit: "C" } as TemperatureField;
    case "UV_INDEX":
      return { ...base, type: "UV_INDEX" } as UvIndexField;
    case "HUMIDITY":
      return { ...base, type: "HUMIDITY" } as HumidityField;
    case "NOTIFICATIONS":
      return { ...base, type: "NOTIFICATIONS" } as NotificationsField;
    case "BLUETOOTH":
      return { ...base, type: "BLUETOOTH" } as BluetoothField;
    case "DO_NOT_DISTURB":
      return { ...base, type: "DO_NOT_DISTURB" } as DoNotDisturbField;
    case "SLEEP_SCORE":
      return { ...base, type: "SLEEP_SCORE" } as SleepScoreField;
    case "RESPIRATION_RATE":
      return { ...base, type: "RESPIRATION_RATE" } as RespirationRateField;
    default:
      return base as Field;
  }
}
