import { useRef, useCallback } from "react";
import {
  LayoutConfig,
  Field,
  FIELD_PLACEHOLDER,
  ProgressStyle,
  Sport,
} from "@/types/LayoutConfig";
import { FIELD_ICONS } from "@/lib/field-icons";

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
  const commonProps = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  if (sport === "swim") {
    return (
      <svg {...commonProps}>
        <circle cx="6.5" cy="5.5" r="2" fill="currentColor" stroke="none" />
        <path d="M3.5 10.5h4l2.5-2.5 3.5 3.5" />
        <path d="M13.5 11.5 17 9l3.5 1.5" />
        <path d="M3 16.5c1.6 1.1 3.2 1.1 4.8 0 1.6-1.1 3.2-1.1 4.8 0 1.6 1.1 3.2 1.1 4.8 0 1.6-1.1 3.2-1.1 4.8 0" />
        <path d="M3 20c1.6 1.1 3.2 1.1 4.8 0 1.6-1.1 3.2-1.1 4.8 0 1.6 1.1 3.2 1.1 4.8 0 1.6-1.1 3.2-1.1 4.8 0" />
      </svg>
    );
  }

  if (sport === "bike") {
    return (
      <svg {...commonProps}>
        <circle cx="6" cy="17" r="3.5" />
        <circle cx="18" cy="17" r="3.5" />
        <path d="m6 17 4-8 4 8 4-8" />
        <path d="M10 9h4" />
        <path d="M14 9h3l1 2" />
        <path d="M10 9 8 6H5" />
      </svg>
    );
  }

  return (
    <svg {...commonProps}>
      <circle cx="14.5" cy="4.5" r="2" fill="currentColor" stroke="none" />
      <path d="m13.5 7-2.5 5 4 2.5 3.5-2.5" />
      <path d="m11 12-4.5 4" />
      <path d="m15 14.5-2 4.5" />
      <path d="m13 19-4.5 2" />
      <path d="m13 19 4.5 1" />
      <path d="m15.5 8.5 3-2" />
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

function renderProgressShape(
  ps: ProgressStyle,
  field: Field,
  scale: number
): React.ReactNode {
  if (ps.shape === "arc" || ps.shape === "ring") {
    const r = ps.radius * scale;
    const thickness = ps.thickness * scale;
    const circumference = 2 * Math.PI * r;
    const fill = ps.shape === "arc" ? 0.68 : 1;
    return (
      <svg
        style={{
          position: "absolute",
          left: field.x * scale - r - thickness / 2,
          top: field.y * scale - r - thickness / 2,
          width: (r + thickness / 2) * 2,
          height: (r + thickness / 2) * 2,
          overflow: "visible",
          pointerEvents: "none",
          zIndex: field.zIndex,
        }}
      >
        <circle
          cx={r + thickness / 2}
          cy={r + thickness / 2}
          r={r}
          fill="none"
          stroke={field.style.backgroundColor ?? "#333333"}
          strokeWidth={thickness}
        />
        <circle
          cx={r + thickness / 2}
          cy={r + thickness / 2}
          r={r}
          fill="none"
          stroke={field.style.color}
          strokeWidth={thickness}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - fill)}
          strokeLinecap="round"
          transform={`rotate(-90 ${r + thickness / 2} ${r + thickness / 2})`}
        />
      </svg>
    );
  }
  if (ps.shape === "bar") {
    const w = ps.width * scale;
    const h = ps.height * scale;
    return (
      <div
        style={{
          position: "absolute",
          left: field.x * scale - w / 2,
          top: field.y * scale + 4 * scale,
          width: w,
          height: h,
          borderRadius: ps.radius ? ps.radius * scale : h / 2,
          background: field.style.backgroundColor ?? "#333333",
          overflow: "hidden",
          zIndex: field.zIndex,
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            width: "68%",
            height: "100%",
            background: field.style.color,
            borderRadius: "inherit",
          }}
        />
      </div>
    );
  }
  return null;
}

interface FieldNodeProps {
  field: Field;
  scale: number;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onDragEnd: (id: string, x: number, y: number) => void;
  onResizeEnd: (id: string, w: number, h: number) => void;
}

function FieldNode({ field, scale, isSelected, onSelect, onDragEnd, onResizeEnd }: FieldNodeProps) {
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

  const placeholder = FIELD_PLACEHOLDER[field.type] ?? field.type;
  const label =
    field.style.prefix || field.style.suffix
      ? `${field.style.prefix ?? ""}${placeholder}${field.style.suffix ?? ""}`
      : placeholder;

  const opacity = field.style.opacity !== undefined ? field.style.opacity / 100 : 1;

  const hasProgress = "progressStyle" in field && field.progressStyle;
  const psNode = hasProgress
    ? renderProgressShape((field as { progressStyle: ProgressStyle }).progressStyle, field, scale)
    : null;
  const fieldSport = "sport" in field ? field.sport : undefined;
  const sportIcon =
    field.showIcon && isFeaturedSport(fieldSport) ? (
      <SportIcon
        sport={fieldSport}
        size={Math.max(14, field.style.fontSize * scale * 0.9)}
      />
    ) : null;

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
            fontSize: field.style.fontSize * scale,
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
                display: "inline-flex",
                flexDirection: "column",
                alignItems: "center",
                verticalAlign: "middle",
                gap: Math.max(1, field.style.fontSize * scale * 0.05),
              }}
            >
              {sportIcon}
              <span>{label}</span>
            </span>
          ) : (
            <>
              {field.showIcon && FIELD_ICONS[field.type] && (
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    verticalAlign: "middle",
                    marginRight: Math.max(2, field.style.fontSize * scale * 0.2),
                  }}
                >
                  {FIELD_ICONS[field.type]}
                </span>
              )}
              {label}
            </>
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

        {sortedFields.map((field) => (
          <FieldNode
            key={field.id}
            field={field}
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
