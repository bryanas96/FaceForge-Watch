import { useRef, useCallback } from "react";
import {
  LayoutConfig,
  Field,
  ProgressStyle,
  Sport,
  DeviceId,
  SPORT_ICONS,
  SPORT_ICON_STROKES,
  fieldPlaceholder,
  resolveGarminFont,
  isNumericOnlyField,
  sportStackMetrics,
  PROGRESS_FIELD_TYPES,
  PROGRESS_PREVIEW_FRACTION,
  progressBarTop,
  progressSweep,
  progressColors,
  backgroundImageBox,
  pngDataUrlSize,
  fieldIconKey,
  inlineIconMetrics,
} from "@/types/LayoutConfig";
import { FieldIcon } from "./FieldIcon";

const CANVAS_DISPLAY_SIZE = 340;

type FeaturedSport = Extract<Sport, "run" | "bike" | "swim">;

function isFeaturedSport(sport: unknown): sport is FeaturedSport {
  return sport === "run" || sport === "bike" || sport === "swim";
}

function SportIcon({
  sport,
  size,
}: {
  sport: FeaturedSport;
  size: number;
}) {
  // Same artwork the code generator exports as SVG drawables for the watch
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={SPORT_ICON_STROKES[sport]}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      style={{ display: "block" }}
    >
      {SPORT_ICONS[sport].map((s, i) =>
        s.kind === "circle" ? (
          <circle
            key={i}
            cx={s.cx}
            cy={s.cy}
            r={s.r}
            fill={s.fill ? "currentColor" : "none"}
            stroke={s.fill ? "none" : "currentColor"}
          />
        ) : (
          <path key={i} d={s.d} />
        ),
      )}
    </svg>
  );
}

function getScale(device: LayoutConfig["device"]) {
  return CANVAS_DISPLAY_SIZE / Math.max(device.width, device.height);
}

function getBg(config: LayoutConfig): string {
  const bg = config.display.background;
  if (bg.type === "solid") return bg.color;
  if (bg.type === "gradient") {
    return `linear-gradient(${bg.angle}deg, ${bg.colorStart}, ${bg.colorEnd})`;
  }
  return "#000000";
}

// Preview of a progressStyle, using the same geometry as the generated watch
// code (lib/api-zod garminDevices.ts): arcs/rings centred on the field and
// swept clockwise from their start angle, bars just under the text.
// Shows PROGRESS_PREVIEW_FRACTION in place of live data.
function renderProgressShape(
  ps: ProgressStyle,
  field: Field,
  scale: number,
  textCenterY: number,
  textHeight: number,
): React.ReactNode {
  const { track, fill } = progressColors(field as never);
  if (ps.shape === "arc" || ps.shape === "ring") {
    const r = ps.radius * scale;
    const thickness = ps.thickness * scale;
    const half = r + thickness / 2;
    const { start, sweep } = progressSweep(ps);
    const point = (deg: number) => {
      const a = (deg * Math.PI) / 180;
      return `${half + r * Math.cos(a)} ${half + r * Math.sin(a)}`;
    };
    // Clockwise SVG arc path (y grows downward, so positive angles turn clockwise)
    const arcPath = (deg: number) =>
      deg >= 359.5
        ? null
        : `M ${point(start)} A ${r} ${r} 0 ${deg > 180 ? 1 : 0} 1 ${point(start + deg)}`;
    const shape = (deg: number, color: string) => {
      const d = arcPath(deg);
      return d ? (
        <path d={d} fill="none" stroke={color} strokeWidth={thickness} />
      ) : (
        <circle cx={half} cy={half} r={r} fill="none" stroke={color} strokeWidth={thickness} />
      );
    };
    return (
      <svg
        style={{
          position: "absolute",
          left: field.x * scale - half,
          top: field.y * scale - half,
          width: half * 2,
          height: half * 2,
          overflow: "visible",
          pointerEvents: "none",
          zIndex: field.zIndex,
        }}
      >
        {shape(sweep, track)}
        {shape(sweep * PROGRESS_PREVIEW_FRACTION, fill)}
      </svg>
    );
  }
  if (ps.shape === "bar") {
    const w = ps.width * scale;
    const h = ps.height * scale;
    const radius = Math.min(ps.radius ?? ps.height / 2, ps.height / 2) * scale;
    return (
      <div
        style={{
          position: "absolute",
          left: field.x * scale - w / 2,
          top: (textCenterY + progressBarTop(textHeight)) * scale,
          width: w,
          height: h,
          borderRadius: radius,
          background: track,
          overflow: "hidden",
          zIndex: field.zIndex,
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            width: `${PROGRESS_PREVIEW_FRACTION * 100}%`,
            height: "100%",
            background: fill,
            borderRadius: radius,
          }}
        />
      </div>
    );
  }
  return null;
}

interface FieldNodeProps {
  field: Field;
  deviceId: DeviceId;
  scale: number;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onDragEnd: (id: string, x: number, y: number) => void;
  onResizeEnd: (id: string, w: number, h: number) => void;
}

function FieldNode({ field, deviceId, scale, isSelected, onSelect, onDragEnd, onResizeEnd }: FieldNodeProps) {
  const dragStart = useRef<{ mx: number; my: number; fx: number; fy: number } | null>(null);
  const resizeStart = useRef<{ mx: number; my: number; fw: number; fh: number } | null>(null);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      e.stopPropagation();
      onSelect(field.id);
      dragStart.current = {
        mx: e.clientX,
        my: e.clientY,
        fx: field.x,
        fy: field.y,
      };
      (e.target as Element).setPointerCapture(e.pointerId);
    },
    [field.id, field.x, field.y, onSelect]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!dragStart.current) return;
      const dx = (e.clientX - dragStart.current.mx) / scale;
      const dy = (e.clientY - dragStart.current.my) / scale;
      onDragEnd(field.id, Math.round(dragStart.current.fx + dx), Math.round(dragStart.current.fy + dy));
    },
    [field.id, scale, onDragEnd]
  );

  const handlePointerUp = useCallback(() => {
    dragStart.current = null;
    resizeStart.current = null;
  }, []);

  const handleResizePointerDown = useCallback(
    (e: React.PointerEvent) => {
      e.stopPropagation();
      e.preventDefault();
      onSelect(field.id);
      resizeStart.current = {
        mx: e.clientX,
        my: e.clientY,
        fw: field.width ?? 80,
        fh: field.height ?? 24,
      };
      (e.target as Element).setPointerCapture(e.pointerId);
    },
    [field.id, field.width, field.height, onSelect]
  );

  const handleResizePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!resizeStart.current) return;
      const dx = (e.clientX - resizeStart.current.mx) / scale;
      const dy = (e.clientY - resizeStart.current.my) / scale;
      const newW = Math.max(20, Math.round(resizeStart.current.fw + dx));
      const newH = Math.max(12, Math.round(resizeStart.current.fh + dy));
      onResizeEnd(field.id, newW, newH);
    },
    [field.id, scale, onResizeEnd]
  );

  if (!field.visible) return null;

  const placeholder = fieldPlaceholder(field);
  // The built-in Garmin font this field will use on the selected device;
  // the preview uses its real line height so layout matches the watch.
  const font = resolveGarminFont(deviceId, field.style.fontSize, isNumericOnlyField(field as never));
  const label =
    field.style.prefix || field.style.suffix
      ? `${field.style.prefix ?? ""}${placeholder}${field.style.suffix ?? ""}`
      : placeholder;

  const opacity = field.style.opacity !== undefined ? field.style.opacity / 100 : 1;

  const fieldSport = "sport" in field ? field.sport : undefined;
  const stack = sportStackMetrics(field.style.fontSize, font.height);
  const hasSportIcon = !!field.showIcon && isFeaturedSport(fieldSport);
  const sportIcon = hasSportIcon ? (
    <SportIcon sport={fieldSport as FeaturedSport} size={stack.iconSize * scale} />
  ) : null;

  // Icon beside the value (non-stacked fields), same key and size as the watch
  const iconKey = hasSportIcon ? undefined : fieldIconKey(field as never);
  const inlineIcon = inlineIconMetrics(font.height);

  // Only types the generator draws progress for (see PROGRESS_FIELD_TYPES)
  const progressStyle = PROGRESS_FIELD_TYPES.has(field.type)
    ? (field as { progressStyle?: ProgressStyle }).progressStyle
    : undefined;
  const textCenterY = field.y + (hasSportIcon ? stack.textCenter : 0);
  const psNode = progressStyle
    ? renderProgressShape(progressStyle, field, scale, textCenterY, font.height)
    : null;

  return (
    <>
      {psNode}
      <div
        data-testid={`field-canvas-${field.id}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        style={{
          position: "absolute",
          left: field.x * scale,
          top: field.y * scale,
          transform: "translate(-50%, -50%)",
          zIndex: field.zIndex + 10,
          cursor: "grab",
          userSelect: "none",
          opacity,
          touchAction: "none",
        }}
      >
        {field.style.backgroundShape && field.style.backgroundShape !== "none" && (
          <div
            style={{
              position: "absolute",
              inset: "-4px -8px",
              background: field.style.backgroundColor ?? "rgba(0,0,0,0.5)",
              borderRadius:
                field.style.backgroundShape === "circle"
                  ? "50%"
                  : field.style.backgroundShape === "pill"
                  ? "9999px"
                  : "6px",
            }}
          />
        )}
        <span
          style={{
            position: "relative",
            fontSize: font.cssSize * scale,
            lineHeight: `${font.height * scale}px`,
            fontWeight: field.style.fontWeight,
            color: field.style.color,
            textAlign: field.style.align,
            display: "block",
            whiteSpace: "nowrap",
            width: field.width ? field.width * scale : undefined,
            minHeight: field.height ? field.height * scale : undefined,
            outline: isSelected ? "2px solid #1a8cff" : "none",
            outlineOffset: "3px",
            borderRadius: "3px",
            padding: "0 2px",
          }}
        >
          {sportIcon ? (
            <span
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: stack.gap * scale,
              }}
            >
              {sportIcon}
              <span>{label}</span>
            </span>
          ) : iconKey ? (
            // Icon + gap + value in one row, as the watch lays it out
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: inlineIcon.gap * scale,
                verticalAlign: "top",
              }}
            >
              <FieldIcon iconKey={iconKey} size={inlineIcon.size * scale} color={field.style.color} />
              <span>{label}</span>
            </span>
          ) : (
            label
          )}
        </span>
        {isSelected && (
          <div
            onPointerDown={handleResizePointerDown}
            onPointerMove={handleResizePointerMove}
            onPointerUp={handlePointerUp}
            style={{
              position: "absolute",
              bottom: -4,
              right: -4,
              width: 10,
              height: 10,
              background: "#1a8cff",
              borderRadius: 2,
              cursor: "se-resize",
              zIndex: 9999,
              touchAction: "none",
            }}
            title="Drag to resize"
          />
        )}
      </div>
    </>
  );
}

interface WatchCanvasProps {
  config: LayoutConfig;
  selectedFieldId: string | null;
  onSelectField: (id: string | null) => void;
  onUpdateFieldPosition: (id: string, x: number, y: number) => void;
  onUpdateFieldSize: (id: string, w: number, h: number) => void;
}

export function WatchCanvas({
  config,
  selectedFieldId,
  onSelectField,
  onUpdateFieldPosition,
  onUpdateFieldSize,
}: WatchCanvasProps) {
  const scale = getScale(config.device);
  const displayW = config.device.width * scale;
  const displayH = config.device.height * scale;
  const isRound = config.device.shape === "round";
  const dimmed = config.display.alwaysOnMode;

  const bg = getBg(config);
  const isGradient = config.display.background.type === "gradient";

  const sortedFields = [...config.fields].sort((a, b) => a.zIndex - b.zIndex);

  // Same box the generator uses, from the rendered PNG's own size
  const bgImage = config.display.backgroundImage;
  const bgPngSize = bgImage ? pngDataUrlSize(bgImage.png) : null;
  const bgBox =
    bgImage && bgPngSize ? backgroundImageBox(bgImage, bgPngSize.height / bgPngSize.width, config.device) : null;

  return (
    <div
      className="watch-glow"
      style={{
        position: "relative",
        width: displayW + 24,
        height: displayH + 24,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <svg
        width={displayW + 24}
        height={displayH + 24}
        style={{ position: "absolute", top: 0, left: 0, pointerEvents: "none" }}
      >
        <defs>
          <radialGradient id="bezel-grad" cx="35%" cy="30%" r="80%">
            <stop offset="0%" stopColor="#5a5a5a" />
            <stop offset="60%" stopColor="#2a2a2a" />
            <stop offset="100%" stopColor="#111111" />
          </radialGradient>
        </defs>
        {isRound ? (
          <circle
            cx={(displayW + 24) / 2}
            cy={(displayH + 24) / 2}
            r={(displayW + 24) / 2 - 1}
            fill="url(#bezel-grad)"
            stroke="#444"
            strokeWidth="1"
          />
        ) : (
          <rect
            x={1}
            y={1}
            width={displayW + 22}
            height={displayH + 22}
            rx={22}
            ry={22}
            fill="url(#bezel-grad)"
            stroke="#444"
            strokeWidth="1"
          />
        )}
      </svg>

      <div
        onPointerDown={() => onSelectField(null)}
        style={{
          position: "relative",
          width: displayW,
          height: displayH,
          borderRadius: isRound ? "50%" : "14px",
          overflow: "hidden",
          background: isGradient ? undefined : bg,
          opacity: dimmed ? 0.4 : 1,
          transition: "opacity 0.3s ease",
          cursor: "default",
          flexShrink: 0,
        }}
      >
        {isGradient && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: bg,
            }}
          />
        )}

        {bgImage && bgBox && (
          // The PNG is already the watch's pixels: scale it without smoothing
          <img
            src={bgImage.png}
            alt=""
            draggable={false}
            style={{
              position: "absolute",
              left: bgBox.x * scale,
              top: bgBox.y * scale,
              width: bgBox.width * scale,
              height: bgBox.height * scale,
              imageRendering: scale >= 1 ? "pixelated" : "auto",
              pointerEvents: "none",
            }}
          />
        )}

        {sortedFields.map((field) => (
          <FieldNode
            key={field.id}
            field={field}
            deviceId={config.device.id}
            scale={scale}
            isSelected={selectedFieldId === field.id}
            onSelect={onSelectField}
            onDragEnd={onUpdateFieldPosition}
            onResizeEnd={onUpdateFieldSize}
          />
        ))}
      </div>
    </div>
  );
}
