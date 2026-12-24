import { useEffect, useState } from "react";
import { Trash2, Copy, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  LayoutConfig,
  Field,
  FieldStyle,
  Background,
  DeviceId,
  resolveGarminFont,
  isNumericOnlyField,
  PROGRESS_FIELD_TYPES,
  DEVICE_SPECS,
  BackgroundImageSchema,
  FIELD_ICON_SHAPES,
  fieldIconKey,
  type BackgroundImage,
} from "@/types/LayoutConfig";
import { FieldIcon } from "./FieldIcon";
import { Switch } from "@/components/ui/switch";
import { BACKGROUND_ART, readImageFile, renderBackgroundPng } from "@/lib/background-image";

interface RightPanelProps {
  config: LayoutConfig;
  selectedFieldId: string | null;
  updateField: (id: string, updates: Partial<Field> | ((f: Field) => Field)) => void;
  updateDisplay: (u: Partial<LayoutConfig["display"]>) => void;
  deleteField: (id: string) => void;
  duplicateField: (id: string) => void;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 min-h-[28px]">
      <Label className="text-xs text-muted-foreground shrink-0 w-20">{label}</Label>
      <div className="flex items-center gap-1 flex-1 justify-end">{children}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="px-3 py-2">
      <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
        {title}
      </p>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

// The text box keeps a local draft while typing and only commits a complete
// #RRGGBB, so the layout (and its autosave) never holds a half-typed colour.
function ColorInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const invalid = !HEX_COLOR.test(draft);

  return (
    <div className="flex items-center gap-1.5">
      <input
        type="color"
        value={HEX_COLOR.test(value) ? value : "#ffffff"}
        onChange={(e) => onChange(e.target.value)}
        className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0 shrink-0"
      />
      <Input
        value={draft}
        maxLength={7}
        onChange={(e) => {
          const v = e.target.value.trim();
          setDraft(v);
          if (HEX_COLOR.test(v)) onChange(v);
        }}
        onBlur={() => setDraft(value)}
        aria-invalid={invalid}
        title={invalid ? "Use #RRGGBB" : undefined}
        className={`h-6 text-xs w-20 font-mono px-1.5 ${invalid ? "border-destructive" : ""}`}
      />
    </div>
  );
}

// Number inputs: ignore empty / non-finite values (e.g. a cleared box or
// "1e999") instead of writing 0 or Infinity into the layout.
function finiteNumber(raw: string): number | undefined {
  if (raw.trim() === "") return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function FieldStyleEditor({
  field,
  deviceId,
  updateField,
}: {
  field: Field;
  deviceId: DeviceId;
  updateField: (id: string, u: Partial<Field> | ((f: Field) => Field)) => void;
}) {
  const s = field.style;
  // Garmin watches only have a few built-in fonts; show which one this size
  // maps to on the selected device (the canvas previews that exact font).
  const garminFont = resolveGarminFont(deviceId, s.fontSize, isNumericOnlyField(field as never));

  const updStyle = (updates: Partial<FieldStyle>) =>
    updateField(field.id, { style: { ...s, ...updates } } as Partial<Field>);

  const updField = (updates: Record<string, unknown>) =>
    updateField(field.id, updates as Partial<Field>);

  return (
    <>
      <Section title="Typography">
        <Row label="Size">
          <span className="text-xs text-muted-foreground w-6 text-right">{s.fontSize}</span>
          <Slider
            data-testid="style-panel-font-size"
            min={8}
            max={96}
            step={1}
            value={[s.fontSize]}
            onValueChange={([v]) => updStyle({ fontSize: v })}
            className="w-28"
          />
        </Row>
        <p
          className="text-[10px] text-muted-foreground text-right -mt-1"
          data-testid="style-panel-garmin-font"
        >
          Watch font: {garminFont.font.replace(/_/g, " ").toLowerCase()} ({garminFont.height}px)
        </p>
        <Row label="Weight">
          <div className="flex gap-1">
            {(["normal", "bold"] as const).map((w) => (
              <Button
                key={w}
                size="sm"
                variant={s.fontWeight === w ? "default" : "outline"}
                className="h-6 px-2 text-xs"
                onClick={() => updStyle({ fontWeight: w })}
              >
                {w === "bold" ? "B" : "N"}
              </Button>
            ))}
          </div>
        </Row>
        <Row label="Font">
          <Select
            value={s.fontFamily ?? "system"}
            onValueChange={(v) => updStyle({ fontFamily: v === "system" ? undefined : v })}
          >
            <SelectTrigger className="h-6 text-xs w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[
                { value: "system", label: "System (default)" },
                { value: "ROBOTO_CONDENSED_GOTHIC_49", label: "Gothic 49" },
                { value: "SYSTEM_TINY", label: "System Tiny" },
                { value: "SYSTEM_SMALL", label: "System Small" },
                { value: "SYSTEM_MEDIUM", label: "System Medium" },
                { value: "SYSTEM_LARGE", label: "System Large" },
                { value: "SYSTEM_NUMBER_HOT", label: "Number Hot" },
                { value: "SYSTEM_NUMBER_THAI_HOT", label: "Number Thai Hot" },
              ].map(({ value, label }) => (
                <SelectItem key={value} value={value} className="text-xs">
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row label="Align">
          <div className="flex gap-1">
            {(["left", "center", "right"] as const).map((a) => (
              <Button
                key={a}
                size="sm"
                variant={s.align === a ? "default" : "outline"}
                className="h-6 px-2 text-[10px]"
                onClick={() => updStyle({ align: a })}
              >
                {a[0].toUpperCase()}
              </Button>
            ))}
          </div>
        </Row>
        <Row label="Color">
          <ColorInput value={s.color} onChange={(v) => updStyle({ color: v })} />
        </Row>
      </Section>

      <Separator />

      <Section title="Background">
        <Row label="Shape">
          <Select
            value={s.backgroundShape ?? "none"}
            onValueChange={(v) =>
              updStyle({ backgroundShape: v as FieldStyle["backgroundShape"] })
            }
          >
            <SelectTrigger className="h-6 text-xs w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["none", "circle", "pill", "roundedRect"].map((sh) => (
                <SelectItem key={sh} value={sh} className="text-xs">
                  {sh}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        {s.backgroundShape && s.backgroundShape !== "none" && (
          <Row label="BG Color">
            <ColorInput
              value={s.backgroundColor ?? "#000000"}
              onChange={(v) => updStyle({ backgroundColor: v })}
            />
          </Row>
        )}
        <Row label="Opacity">
          <span className="text-xs text-muted-foreground w-6 text-right">
            {s.opacity ?? 100}
          </span>
          <Slider
            data-testid="style-panel-opacity"
            min={0}
            max={100}
            step={1}
            value={[s.opacity ?? 100]}
            onValueChange={([v]) => updStyle({ opacity: v })}
            className="w-28"
          />
        </Row>
      </Section>

      <Separator />

      <Section title="Position">
        <Row label="X">
          <Input
            type="number"
            value={field.x}
            onChange={(e) => { const n = finiteNumber(e.target.value); if (n !== undefined) updField({ x: n }); }}
            className="h-6 text-xs w-20 px-1.5"
          />
        </Row>
        <Row label="Y">
          <Input
            type="number"
            value={field.y}
            onChange={(e) => { const n = finiteNumber(e.target.value); if (n !== undefined) updField({ y: n }); }}
            className="h-6 text-xs w-20 px-1.5"
          />
        </Row>
        <Row label="Z-Index">
          <Input
            type="number"
            value={field.zIndex}
            onChange={(e) => { const n = finiteNumber(e.target.value); if (n !== undefined) updField({ zIndex: n }); }}
            className="h-6 text-xs w-20 px-1.5"
          />
        </Row>
      </Section>

      <Separator />

      <Section title="Decoration">
        <Row label="Prefix">
          <Input
            value={s.prefix ?? ""}
            onChange={(e) => updStyle({ prefix: e.target.value })}
            maxLength={16}
            className="h-6 text-xs w-28 px-1.5"
            placeholder="e.g. HR:"
          />
        </Row>
        <Row label="Suffix">
          <Input
            value={s.suffix ?? ""}
            onChange={(e) => updStyle({ suffix: e.target.value })}
            maxLength={16}
            className="h-6 text-xs w-28 px-1.5"
            placeholder="e.g. bpm"
          />
        </Row>
        {FIELD_ICON_SHAPES[field.type] && (
          <Row label="Show icon">
            {(() => {
              // The icon this field would get (swim/bike/run use the sport icon above the value)
              const key = fieldIconKey({ ...(field as never as { type: string; sport?: string }), showIcon: true });
              return key ? (
                <span className="mr-1 text-muted-foreground">
                  <FieldIcon iconKey={key} size={16} color="currentColor" />
                </span>
              ) : null;
            })()}
            <Button
              size="sm"
              variant={(field as unknown as Record<string, unknown>).showIcon ? "default" : "outline"}
              className="h-6 px-2 text-xs"
              onClick={() =>
                updField({ showIcon: !(field as unknown as Record<string, unknown>).showIcon })
              }
            >
              {(field as unknown as Record<string, unknown>).showIcon ? "On" : "Off"}
            </Button>
          </Row>
        )}
      </Section>

      <Separator />
      <ProgressStyleEditor field={field} updField={updField} />
      <FieldSpecificEditor field={field} updField={updField} />
    </>
  );
}

// Same set the generator draws (lib/api-zod garminDevices.ts); other types
// have no progressStyle in the schema or no data to fill it.
const PROGRESS_CAPABLE_TYPES = PROGRESS_FIELD_TYPES;

function ProgressStyleEditor({
  field,
  updField,
}: {
  field: Field;
  updField: (u: Record<string, unknown>) => void;
}) {
  if (!PROGRESS_CAPABLE_TYPES.has(field.type)) return null;

  const ps = (field as unknown as Record<string, unknown>).progressStyle as
    | { shape: "bar"; width: number; height: number; radius?: number }
    | { shape: "arc"; radius: number; thickness: number; startAngle: number; endAngle: number }
    | { shape: "ring"; radius: number; thickness: number }
    | undefined;

  const currentShape = ps?.shape ?? "none";

  const setShape = (shape: string) => {
    if (shape === "none") {
      updField({ progressStyle: undefined });
    } else if (shape === "bar") {
      updField({ progressStyle: { shape: "bar", width: 80, height: 8, radius: 4 } });
    } else if (shape === "arc") {
      updField({ progressStyle: { shape: "arc", radius: 40, thickness: 6, startAngle: -90, endAngle: 270 } });
    } else if (shape === "ring") {
      updField({ progressStyle: { shape: "ring", radius: 40, thickness: 6 } });
    }
  };

  const updPs = (updates: Record<string, unknown>) =>
    updField({ progressStyle: { ...ps, ...updates } });

  return (
    <>
      <Section title="Progress Indicator">
        <Row label="Shape">
          <div className="flex gap-1 flex-wrap">
            {/* WEEKLY_GOAL always has an indicator (required by the schema) */}
            {(field.type === "WEEKLY_GOAL" ? ["bar", "arc", "ring"] : ["none", "bar", "arc", "ring"]).map((sh) => (
              <Button
                key={sh}
                size="sm"
                variant={currentShape === sh ? "default" : "outline"}
                className="h-6 px-2 text-xs"
                onClick={() => setShape(sh)}
              >
                {sh}
              </Button>
            ))}
          </div>
        </Row>
        {ps && ps.shape === "bar" && (
          <>
            <Row label="Width">
              <Input
                type="number"
                value={ps.width}
                onChange={(e) => { const n = finiteNumber(e.target.value); if (n !== undefined) updPs({ width: n }); }}
                className="h-6 text-xs w-20 px-1.5"
              />
            </Row>
            <Row label="Height">
              <Input
                type="number"
                value={ps.height}
                onChange={(e) => { const n = finiteNumber(e.target.value); if (n !== undefined) updPs({ height: n }); }}
                className="h-6 text-xs w-20 px-1.5"
              />
            </Row>
            <Row label="Radius">
              <Input
                type="number"
                value={ps.radius ?? 4}
                onChange={(e) => { const n = finiteNumber(e.target.value); if (n !== undefined) updPs({ radius: n }); }}
                className="h-6 text-xs w-20 px-1.5"
              />
            </Row>
          </>
        )}
        {ps && (ps.shape === "arc" || ps.shape === "ring") && (
          <>
            <Row label="Radius">
              <Input
                type="number"
                value={ps.radius}
                onChange={(e) => { const n = finiteNumber(e.target.value); if (n !== undefined) updPs({ radius: n }); }}
                className="h-6 text-xs w-20 px-1.5"
              />
            </Row>
            <Row label="Thickness">
              <Input
                type="number"
                value={ps.thickness}
                onChange={(e) => { const n = finiteNumber(e.target.value); if (n !== undefined) updPs({ thickness: n }); }}
                className="h-6 text-xs w-20 px-1.5"
              />
            </Row>
            {ps.shape === "arc" && (
              <>
                <Row label="Start °">
                  <Input
                    type="number"
                    value={(ps as { startAngle: number }).startAngle}
                    onChange={(e) => { const n = finiteNumber(e.target.value); if (n !== undefined) updPs({ startAngle: n }); }}
                    className="h-6 text-xs w-20 px-1.5"
                  />
                </Row>
                <Row label="End °">
                  <Input
                    type="number"
                    value={(ps as { endAngle: number }).endAngle}
                    onChange={(e) => { const n = finiteNumber(e.target.value); if (n !== undefined) updPs({ endAngle: n }); }}
                    className="h-6 text-xs w-20 px-1.5"
                  />
                </Row>
              </>
            )}
          </>
        )}
      </Section>
      <Separator />
    </>
  );
}

function FieldSpecificEditor({
  field,
  updField,
}: {
  field: Field;
  updField: (u: Record<string, unknown>) => void;
}) {
  if (field.type === "TIME") {
    return (
      <Section title="Time Options">
        <Row label="Format">
          <div className="flex gap-1">
            {(["12h", "24h"] as const).map((f) => (
              <Button
                key={f}
                size="sm"
                variant={field.format === f ? "default" : "outline"}
                className="h-6 px-2 text-xs"
                onClick={() => updField({ format: f })}
              >
                {f}
              </Button>
            ))}
          </div>
        </Row>
        <Row label="Seconds">
          <Button
            size="sm"
            variant={field.showSeconds ? "default" : "outline"}
            className="h-6 px-2 text-xs"
            onClick={() => updField({ showSeconds: !field.showSeconds })}
          >
            {field.showSeconds ? "On" : "Off"}
          </Button>
        </Row>
      </Section>
    );
  }

  if (field.type === "DATE") {
    return (
      <Section title="Date Options">
        <Row label="Format">
          <Input
            value={field.format}
            onChange={(e) => updField({ format: e.target.value })}
            maxLength={20}
            className="h-6 text-xs w-28 px-1.5"
            placeholder="ddd DD MMM"
          />
        </Row>
      </Section>
    );
  }

  if (field.type === "HEART_RATE") {
    const defaultZoneColors = ["#60A5FA", "#4ADE80", "#FACC15", "#FB923C", "#EF4444"];
    const zoneColors = field.zoneColors ?? defaultZoneColors;
    return (
      <Section title="Heart Rate">
        <Row label="Show Zone">
          <Button
            size="sm"
            variant={field.showZone ? "default" : "outline"}
            className="h-6 px-2 text-xs"
            onClick={() => updField({ showZone: !field.showZone })}
          >
            {field.showZone ? "On" : "Off"}
          </Button>
        </Row>
        {field.showZone &&
          [1, 2, 3, 4, 5].map((z, i) => (
            <Row key={z} label={`Zone ${z}`}>
              <ColorInput
                value={zoneColors[i] ?? "#FFFFFF"}
                onChange={(v) => {
                  const next = [...zoneColors];
                  next[i] = v;
                  updField({ zoneColors: next });
                }}
              />
            </Row>
          ))}
      </Section>
    );
  }

  if (field.type === "BATTERY") {
    return (
      <Section title="Battery">
        <Row label="Display">
          <Select
            value={field.displayAs}
            onValueChange={(v) => updField({ displayAs: v })}
          >
            <SelectTrigger className="h-6 text-xs w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["percent", "icon", "both"].map((v) => (
                <SelectItem key={v} value={v} className="text-xs">
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row label="Low Color">
          <ColorInput
            value={field.lowThresholdColor ?? "#EF4444"}
            onChange={(v) => updField({ lowThresholdColor: v })}
          />
        </Row>
      </Section>
    );
  }

  if (field.type === "WEEKLY_GOAL") {
    const units = field.metric === "duration" ? ["h", "min"] : ["km", "mi", "m", "yd"];
    return (
      <Section title="Weekly Goal">
        <Row label="Sport">
          <Select value={field.sport} onValueChange={(v) => updField({ sport: v })}>
            <SelectTrigger className="h-6 text-xs w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["run", "bike", "swim", "hike", "ski", "all"].map((s) => (
                <SelectItem key={s} value={s} className="text-xs">
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row label="Metric">
          <Select
            value={field.metric}
            onValueChange={(v) =>
              // Switching metric resets the unit to one that metric understands
              updField({ metric: v, unit: v === "duration" ? "h" : v === "distance" ? "km" : "kcal" })
            }
          >
            <SelectTrigger className="h-6 text-xs w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["distance", "duration", "calories"].map((m) => (
                <SelectItem key={m} value={m} className="text-xs">
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        {field.metric === "calories" ? (
          <p className="text-[10px] text-muted-foreground leading-snug">
            Garmin doesn't give watch faces weekly calories, so this shows "--" on the watch.
          </p>
        ) : (
          <Row label="Goal">
            <Input
              type="number"
              value={field.goal}
              onChange={(e) => {
                const n = finiteNumber(e.target.value);
                if (n !== undefined && n >= 0) updField({ goal: n });
              }}
              className="h-6 text-xs w-16 px-1.5"
            />
            <Select value={units.includes(field.unit) ? field.unit : units[0]} onValueChange={(v) => updField({ unit: v })}>
              <SelectTrigger className="h-6 text-xs w-16">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {units.map((u) => (
                  <SelectItem key={u} value={u} className="text-xs">
                    {u}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Row>
        )}
        {field.metric === "distance" && field.sport === "all" && (
          <p className="text-[10px] text-muted-foreground leading-snug">
            "all" has no combined weekly distance on the watch; pick a sport.
          </p>
        )}
        <Row label="Track">
          <ColorInput
            value={field.colors.background}
            onChange={(v) => updField({ colors: { ...field.colors, background: v } })}
          />
        </Row>
        <Row label="Fill">
          <ColorInput
            value={field.colors.fill}
            onChange={(v) => updField({ colors: { ...field.colors, fill: v } })}
          />
        </Row>
      </Section>
    );
  }

  if (field.type === "WEEKLY_DISTANCE") {
    return (
      <Section title="Weekly Distance">
        <Row label="Sport">
          <Select value={field.sport} onValueChange={(v) => updField({ sport: v })}>
            <SelectTrigger className="h-6 text-xs w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["run", "bike", "swim", "hike", "ski", "all"].map((s) => (
                <SelectItem key={s} value={s} className="text-xs">
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row label="Unit">
          <Select value={field.unit} onValueChange={(v) => updField({ unit: v })}>
            <SelectTrigger className="h-6 text-xs w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["km", "mi", "m", "yd"].map((u) => (
                <SelectItem key={u} value={u} className="text-xs">
                  {u}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row label="Goal">
          <Input
            type="number"
            value={field.goal ?? ""}
            onChange={(e) =>
              updField({ goal: finiteNumber(e.target.value) })
            }
            className="h-6 text-xs w-16 px-1.5"
            placeholder="e.g. 50"
          />
          <span className="text-xs text-muted-foreground">{field.unit}</span>
        </Row>
        <Row label="Show unit">
          <Button
            size="sm"
            variant={field.showUnit !== false ? "default" : "outline"}
            className="h-6 px-2 text-xs"
            onClick={() => updField({ showUnit: field.showUnit === false })}
          >
            {field.showUnit !== false ? "On" : "Off"}
          </Button>
        </Row>
        <Row label="Icon">
          <Button
            size="sm"
            variant={field.showIcon ? "default" : "outline"}
            className="h-6 px-2 text-xs"
            onClick={() => updField({ showIcon: !field.showIcon })}
          >
            {field.showIcon ? "On" : "Off"}
          </Button>
        </Row>
        {field.sport === "all" && (
          <p className="text-[10px] text-amber-400 leading-snug">
            There is no all-sports weekly total on the watch: this field shows "--".
          </p>
        )}
        {(field.sport === "swim" || field.sport === "hike" || field.sport === "ski") && (
          <p className="text-[10px] text-muted-foreground leading-snug">
            Summed from the watch's own activity history this week. Activities
            recorded on another device, and multisport/triathlon legs, are not
            included.
          </p>
        )}
      </Section>
    );
  }

  if (field.type === "WEEKLY_DURATION") {
    return (
      <Section title="Weekly Duration">
        <Row label="Sport">
          <Select value={field.sport} onValueChange={(v) => updField({ sport: v })}>
            <SelectTrigger className="h-6 text-xs w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["run", "bike", "swim", "hike", "ski", "all"].map((s) => (
                <SelectItem key={s} value={s} className="text-xs">
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row label="Format">
          <Select value={field.format} onValueChange={(v) => updField({ format: v })}>
            <SelectTrigger className="h-6 text-xs w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["hm", "minutes"].map((f) => (
                <SelectItem key={f} value={f} className="text-xs">
                  {f}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
      </Section>
    );
  }

  if (field.type === "COUNTDOWN") {
    return (
      <Section title="Countdown">
        <Row label="Target">
          <Input
            type="date"
            value={field.targetDate}
            onChange={(e) => {
              // Ignore a cleared/partial date instead of storing ""
              if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) updField({ targetDate: e.target.value });
            }}
            className="h-6 text-xs w-32 px-1.5"
          />
        </Row>
        <Row label="Label">
          <Input
            value={field.label}
            onChange={(e) => updField({ label: e.target.value })}
            maxLength={32}
            className="h-6 text-xs w-28 px-1.5"
            placeholder="Event"
          />
        </Row>
        <Row label="Format">
          <Select value={field.format} onValueChange={(v) => updField({ format: v })}>
            <SelectTrigger className="h-6 text-xs w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["days", "weeks", "daysAndHours"].map((f) => (
                <SelectItem key={f} value={f} className="text-xs">
                  {f}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
      </Section>
    );
  }

  if (field.type === "CUSTOM_TEXT") {
    return (
      <Section title="Custom Text">
        <textarea
          value={field.text}
          onChange={(e) =>
            // Line breaks are allowed; other control characters (tabs, etc.) are not
            updField({ text: e.target.value.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]/g, "") })
          }
          maxLength={120}
          className="w-full h-16 bg-muted/30 border border-border rounded text-xs p-1.5 resize-none focus:outline-none focus:ring-1 focus:ring-primary"
          placeholder="Your text here..."
        />
      </Section>
    );
  }

  if (field.type === "WEATHER") {
    return (
      <Section title="Weather">
        <Row label="Unit">
          <div className="flex gap-1">
            {(["C", "F"] as const).map((u) => (
              <Button
                key={u}
                size="sm"
                variant={field.unit === u ? "default" : "outline"}
                className="h-6 px-2 text-xs"
                onClick={() => updField({ unit: u })}
              >
                °{u}
              </Button>
            ))}
          </div>
        </Row>
      </Section>
    );
  }

  if (field.type === "SUNRISE") {
    return (
      <Section title="Sunrise">
        <Row label="Show">
          <Select value={field.show} onValueChange={(v) => updField({ show: v })}>
            <SelectTrigger className="h-6 text-xs w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["sunrise", "sunset", "both"].map((v) => (
                <SelectItem key={v} value={v} className="text-xs">
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
      </Section>
    );
  }

  if (field.type === "VO2MAX") {
    return (
      <Section title="VO2 Max">
        <Row label="Sport">
          <div className="flex gap-1">
            {(["run", "bike"] as const).map((s) => (
              <Button
                key={s}
                size="sm"
                variant={field.sport === s ? "default" : "outline"}
                className="h-6 px-2 text-xs"
                onClick={() => updField({ sport: s })}
              >
                {s}
              </Button>
            ))}
          </div>
        </Row>
      </Section>
    );
  }

  if (field.type === "TEMPERATURE") {
    return (
      <Section title="Temperature">
        <Row label="Unit">
          <div className="flex gap-1">
            {(["C", "F"] as const).map((u) => (
              <Button
                key={u}
                size="sm"
                variant={field.unit === u ? "default" : "outline"}
                className="h-6 px-2 text-xs"
                onClick={() => updField({ unit: u })}
              >
                °{u}
              </Button>
            ))}
          </div>
        </Row>
      </Section>
    );
  }

  return null;
}

function PercentSlider({
  value,
  min,
  max,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <>
      <span className="text-xs text-muted-foreground w-9 text-right">{value}%</span>
      <Slider
        min={min}
        max={max}
        step={1}
        value={[value]}
        onValueChange={([v]) => onChange(v)}
        className="w-24"
      />
    </>
  );
}

// A picture behind every field (see lib/background-image.ts). Choosing one
// renders its PNG right away so the layout is always exportable; later
// changes are re-rendered by useFaceForge.
function BackgroundImageSection({
  config,
  updateDisplay,
}: {
  config: LayoutConfig;
  updateDisplay: (u: Partial<LayoutConfig["display"]>) => void;
}) {
  const img = config.display.backgroundImage;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isMip = DEVICE_SPECS[config.device.id]?.panel === "mip";

  const choose = async (name: string, source: string, defaults: Omit<BackgroundImage, "name" | "source" | "png">) => {
    setBusy(true);
    setError(null);
    try {
      const draft: BackgroundImage = { name, source, png: "", ...defaults };
      const png = await renderBackgroundPng(config, draft);
      const next = { ...draft, png };
      if (!BackgroundImageSchema.safeParse(next).success) {
        throw new Error("The image is too large. Try a smaller file.");
      }
      updateDisplay({ backgroundImage: next });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const source = await readImageFile(file);
      const base = file.name.replace(/\.[^.]+$/, "").replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 64) || "Image";
      await choose(base, source, {
        size: img?.size ?? 100,
        offsetX: 0,
        offsetY: 0,
        opacity: img?.opacity ?? 100,
        dither: !file.type.includes("svg") && !file.type.includes("png"),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const set = (u: Partial<BackgroundImage>) => img && updateDisplay({ backgroundImage: { ...img, ...u } });

  return (
    <Section title="Background Image">
      <Row label="Art">
        <div className="flex gap-1 flex-wrap justify-end">
          {BACKGROUND_ART.map((art) => (
            <Button
              key={art.id}
              size="sm"
              variant={img?.name === art.name ? "default" : "outline"}
              className="h-6 px-2 text-xs"
              disabled={busy}
              onClick={() => choose(art.name, art.source(), art.defaults)}
            >
              {art.name}
            </Button>
          ))}
        </div>
      </Row>
      <Row label="Upload">
        <Button asChild size="sm" variant="outline" className="h-6 px-2 text-xs cursor-pointer" disabled={busy}>
          <label>
            {busy ? "Rendering…" : "Choose image…"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              disabled={busy}
              className="sr-only"
              onChange={(e) => {
                void onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </Button>
      </Row>
      {error && <p className="text-[11px] text-destructive">{error}</p>}
      {img && (
        <>
          <Row label="Image">
            <span className="text-xs truncate max-w-[110px]" title={img.name}>{img.name}</span>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-xs"
              onClick={() => updateDisplay({ backgroundImage: undefined })}
            >
              <Trash2 className="w-3 h-3" />
            </Button>
          </Row>
          <Row label="Size">
            <PercentSlider value={img.size} min={5} max={100} onChange={(v) => set({ size: v })} />
          </Row>
          <Row label="Opacity">
            <PercentSlider value={img.opacity} min={5} max={100} onChange={(v) => set({ opacity: v })} />
          </Row>
          <Row label="Move X">
            <PercentSlider value={img.offsetX} min={-50} max={50} onChange={(v) => set({ offsetX: v })} />
          </Row>
          <Row label="Move Y">
            <PercentSlider value={img.offsetY} min={-50} max={50} onChange={(v) => set({ offsetY: v })} />
          </Row>
          {isMip && (
            <Row label="Dither">
              <Switch checked={img.dither} onCheckedChange={(v) => set({ dither: v })} />
            </Row>
          )}
          <p className="text-[11px] text-muted-foreground">
            {isMip
              ? "This screen shows 64 colours: the preview is already reduced to them. Turn on dither for photos."
              : "Hidden while the watch is in always-on (low power) mode, to respect AMOLED burn-in limits."}
          </p>
        </>
      )}
    </Section>
  );
}

function GlobalStylePanel({
  config,
  updateDisplay,
}: {
  config: LayoutConfig;
  updateDisplay: (u: Partial<LayoutConfig["display"]>) => void;
}) {
  const bg = config.display.background;

  const setBgType = (type: Background["type"]) => {
    if (type === "solid") {
      updateDisplay({ background: { type: "solid", color: "#000000" } });
    } else if (type === "gradient") {
      updateDisplay({
        background: {
          type: "gradient",
          colorStart: "#000000",
          colorEnd: "#1a1a2e",
          angle: 135,
        },
      });
    }
  };

  return (
    <>
      <Section title="Background">
        <Row label="Type">
          <div className="flex gap-1">
            {(["solid", "gradient"] as const).map((t) => (
              <Button
                key={t}
                size="sm"
                variant={bg.type === t ? "default" : "outline"}
                className="h-6 px-2 text-xs"
                onClick={() => setBgType(t)}
              >
                {t}
              </Button>
            ))}
          </div>
        </Row>
        {bg.type === "solid" && (
          <Row label="Color">
            <ColorInput
              value={bg.color}
              onChange={(v) => updateDisplay({ background: { type: "solid", color: v } })}
            />
          </Row>
        )}
        {bg.type === "gradient" && (
          <>
            <Row label="Start">
              <ColorInput
                value={bg.colorStart}
                onChange={(v) =>
                  updateDisplay({ background: { ...bg, colorStart: v } })
                }
              />
            </Row>
            <Row label="End">
              <ColorInput
                value={bg.colorEnd}
                onChange={(v) =>
                  updateDisplay({ background: { ...bg, colorEnd: v } })
                }
              />
            </Row>
            <Row label="Angle">
              <span className="text-xs text-muted-foreground w-8 text-right">{bg.angle}°</span>
              <Slider
                min={0}
                max={360}
                step={15}
                value={[bg.angle]}
                onValueChange={([v]) =>
                  updateDisplay({ background: { ...bg, angle: v } })
                }
                className="w-24"
              />
            </Row>
          </>
        )}
      </Section>
      <Separator />
      <BackgroundImageSection config={config} updateDisplay={updateDisplay} />
      <Separator />
      <Section title="Accent Color">
        <Row label="Color">
          <ColorInput
            value={config.display.accentColor ?? "#3B82F6"}
            onChange={(v) => updateDisplay({ accentColor: v })}
          />
        </Row>
      </Section>
      <Separator />
      <Section title="Info">
        <div className="text-xs text-muted-foreground space-y-1">
          <p>Device: <span className="text-foreground">{config.device.id}</span></p>
          <p>Resolution: <span className="text-foreground">{config.device.width}×{config.device.height}</span></p>
          <p>Theme: <span className="text-foreground">{config.display.theme}</span></p>
          <p>Fields: <span className="text-foreground">{config.fields.length}</span></p>
        </div>
      </Section>
    </>
  );
}

export function RightPanel({
  config,
  selectedFieldId,
  updateField,
  updateDisplay,
  deleteField,
  duplicateField,
}: RightPanelProps) {
  const selectedField = config.fields.find((f) => f.id === selectedFieldId) ?? null;

  return (
    <div className="w-[272px] flex-shrink-0 border-l bg-card flex flex-col overflow-hidden">
      {selectedField ? (
        <>
          <div className="flex items-center justify-between px-3 py-2 border-b shrink-0">
            <div>
              <p className="text-xs font-medium">{selectedField.type}</p>
              <p className="text-[10px] text-muted-foreground">{selectedField.id}</p>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0"
                title={selectedField.visible ? "Hide field" : "Show field"}
                onClick={() =>
                  updateField(selectedField.id, { visible: !selectedField.visible } as Partial<Field>)
                }
              >
                {selectedField.visible ? (
                  <Eye className="w-3 h-3" />
                ) : (
                  <EyeOff className="w-3 h-3" />
                )}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0"
                title="Duplicate"
                onClick={() => duplicateField(selectedField.id)}
              >
                <Copy className="w-3 h-3" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0 text-destructive hover:text-destructive"
                title="Delete"
                onClick={() => deleteField(selectedField.id)}
              >
                <Trash2 className="w-3 h-3" />
              </Button>
            </div>
          </div>
          <ScrollArea className="flex-1">
            <FieldStyleEditor
              field={selectedField}
              deviceId={config.device.id}
              updateField={updateField}
            />
          </ScrollArea>
        </>
      ) : (
        <>
          <div className="px-3 py-2 border-b shrink-0">
            <p className="text-xs font-medium">Global Style</p>
            <p className="text-[10px] text-muted-foreground">Select a field to style it</p>
          </div>
          <ScrollArea className="flex-1">
            <GlobalStylePanel config={config} updateDisplay={updateDisplay} />
          </ScrollArea>
        </>
      )}
    </div>
  );
}
