// Restoring a saved layout (localStorage autosave) safely.
//
// Saved data may come from an older version of the app or be corrupted, and
// it ends up in generated watch-face source, so it goes through the same
// schema the server enforces. Recoverable problems are repaired; fields that
// still don't validate are dropped individually rather than losing the whole
// design.

import {
  BackgroundImageSchema,
  FieldSchema,
  LayoutConfigSchema,
  type LayoutConfig,
  type Field,
} from "@/types/LayoutConfig";

const HEX = /^#[0-9a-fA-F]{6}$/;
const SHORT_HEX = /^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/;
const CONTROL = /[\u0000-\u001f\u007f\u2028\u2029]+/g;
const MAX_FIELDS = 64;

export interface RestoreResult {
  config: LayoutConfig;
  /** Number of fields that could not be repaired and were removed */
  droppedFields: number;
  /** Whether anything had to be repaired */
  repaired: boolean;
}

type Json = Record<string, unknown>;

function isObject(v: unknown): v is Json {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// "#abc" → "#aabbcc"; anything else that is not #RRGGBB → fallback
function fixColor(v: unknown, fallback: string): string {
  if (typeof v === "string") {
    if (HEX.test(v)) return v;
    const m = SHORT_HEX.exec(v);
    if (m) return `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`;
  }
  return fallback;
}

function fixText(v: unknown, max: number, fallback: string): string {
  if (typeof v !== "string") return fallback;
  return v.replace(CONTROL, " ").slice(0, max);
}

function repairField(raw: unknown, index: number): unknown {
  if (!isObject(raw)) return raw;
  const f: Json = { ...raw };
  if (typeof f.id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(f.id)) {
    f.id = `field_restored_${index}`;
  }
  if (isObject(f.style)) {
    const s: Json = { ...f.style };
    s.color = fixColor(s.color, "#FFFFFF");
    for (const key of ["backgroundColor", "borderColor"]) {
      if (s[key] !== undefined) s[key] = fixColor(s[key], "#000000");
    }
    for (const key of ["prefix", "suffix"]) {
      if (s[key] !== undefined) s[key] = fixText(s[key], 16, "");
    }
    f.style = s;
  }
  if (typeof f.label === "string") f.label = fixText(f.label, 32, "");
  return f;
}

/**
 * Validate (and if needed repair) a parsed autosave. Returns null when the
 * layout as a whole is unusable.
 */
export function restoreLayout(raw: unknown): RestoreResult | null {
  const direct = LayoutConfigSchema.safeParse(raw);
  if (direct.success) return { config: direct.data, droppedFields: 0, repaired: false };
  if (!isObject(raw)) return null;

  // Repair the envelope (name, colours) …
  const meta = isObject(raw.meta) ? { ...raw.meta } : {};
  meta.name = fixText(meta.name, 64, "My Watch Face");
  if (typeof meta.createdAt !== "string" || meta.createdAt.length > 40) {
    meta.createdAt = new Date().toISOString();
  }
  const display = isObject(raw.display) ? { ...raw.display } : {};
  if (isObject(display.background)) {
    const bg: Json = { ...display.background };
    if (bg.type === "solid") bg.color = fixColor(bg.color, "#000000");
    if (bg.type === "gradient") {
      bg.colorStart = fixColor(bg.colorStart, "#000000");
      bg.colorEnd = fixColor(bg.colorEnd, "#000000");
    }
    display.background = bg;
  }
  if (display.accentColor !== undefined) display.accentColor = fixColor(display.accentColor, "#00AAFF");
  // A background picture is all or nothing: drop it rather than lose the design
  if (display.backgroundImage !== undefined && !BackgroundImageSchema.safeParse(display.backgroundImage).success) {
    delete display.backgroundImage;
  }

  const envelope = LayoutConfigSchema.omit({ fields: true }).safeParse({ ...raw, meta, display });
  if (!envelope.success) return null;

  // … then keep every field that validates after repair
  const rawFields = Array.isArray(raw.fields) ? raw.fields : [];
  const fields: Field[] = [];
  rawFields.forEach((rf, i) => {
    const parsed = FieldSchema.safeParse(repairField(rf, i));
    if (parsed.success && fields.length < MAX_FIELDS) fields.push(parsed.data);
  });

  return {
    config: { ...envelope.data, fields },
    droppedFields: rawFields.length - fields.length,
    repaired: true,
  };
}
