import {
  FIELD_ICON_SHAPES,
  FIELD_ICON_STROKE,
  FILLED_FIELD_ICONS,
} from "@/types/LayoutConfig";

// The icon drawn beside a field's value: the same shapes, stroke and fill the
// generator exports as an SVG drawable (see lib/api-zod/src/fieldIcons.ts).
export function FieldIcon({ iconKey, size, color }: { iconKey: string; size: number; color: string }) {
  const shapes = FIELD_ICON_SHAPES[iconKey];
  if (!shapes) return null;
  const filled = FILLED_FIELD_ICONS.has(iconKey);
  const paint = { fill: filled ? color : "none", stroke: color };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      strokeWidth={FIELD_ICON_STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ display: "block", flexShrink: 0 }}
      aria-hidden
    >
      {shapes.map((s, i) =>
        s.kind === "circle" ? (
          <circle key={i} cx={s.cx} cy={s.cy} r={s.r} {...paint} />
        ) : (
          <path key={i} d={s.d} {...paint} />
        ),
      )}
    </svg>
  );
}
