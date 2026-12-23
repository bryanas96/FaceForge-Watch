import {
  DEVICE_SPECS,
  MIP_LEVELS,
  backgroundImageBox,
  type BackgroundImage,
  type LayoutConfig,
} from "@workspace/api-zod";

// Renders a layout's background picture into the PNG the watch draws (see
// BackgroundImageSchema). Everything that changes pixels happens here, so the
// editor preview and the exported face are the same image:
//   1. trim transparent margins of the source,
//   2. scale it to the exact box on the selected device,
//   3. fade it into the background colour (opacity) and flatten it — watch
//      bitmaps have no partial transparency,
//   4. on 64-colour (MIP) screens, snap every pixel to the watch palette,
//      optionally with Floyd–Steinberg dithering.

/** Longest side kept for uploaded sources: the biggest screen is 454 px. */
const SOURCE_MAX_SIDE = 908;

/** Resolution an SVG source is rasterised at before trimming. */
const SVG_RASTER_WIDTH = 2400;

/** The colour the watch fills before drawing the picture. */
export function backgroundFillColor(config: LayoutConfig): string {
  const bg = config.display.background;
  if (bg.type === "solid") return bg.color;
  if (bg.type === "gradient") return bg.colorStart; // the watch draws gradients as colorStart
  return "#000000";
}

/** Everything the rendered PNG depends on; re-render when it changes. */
export function backgroundRenderKey(config: LayoutConfig): string | null {
  const img = config.display.backgroundImage;
  if (!img) return null;
  return [
    img.source.length,
    img.source.slice(-64),
    img.size,
    img.offsetX,
    img.offsetY,
    img.opacity,
    img.dither,
    config.device.id,
    config.device.width,
    config.device.height,
    backgroundFillColor(config),
  ].join("|");
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("The image could not be read"));
    el.src = src;
  });
}

/** Draws the source on a canvas, trimmed to its non-transparent pixels. */
async function trimmedSource(source: string): Promise<HTMLCanvasElement> {
  const el = await loadImage(source);
  const isSvg = source.startsWith("data:image/svg+xml");
  const w = isSvg ? SVG_RASTER_WIDTH : el.naturalWidth;
  const h = isSvg
    ? Math.round((SVG_RASTER_WIDTH * (el.naturalHeight || 1)) / (el.naturalWidth || 1))
    : el.naturalHeight;
  const full = document.createElement("canvas");
  full.width = Math.max(1, w);
  full.height = Math.max(1, h);
  const ctx = full.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(el, 0, 0, full.width, full.height);

  const { data } = ctx.getImageData(0, 0, full.width, full.height);
  let minX = full.width, minY = full.height, maxX = -1, maxY = -1;
  for (let y = 0; y < full.height; y++) {
    for (let x = 0; x < full.width; x++) {
      if (data[(y * full.width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return full; // fully transparent: keep as is
  const crop = document.createElement("canvas");
  crop.width = maxX - minX + 1;
  crop.height = maxY - minY + 1;
  crop.getContext("2d")!.drawImage(full, minX, minY, crop.width, crop.height, 0, 0, crop.width, crop.height);
  return crop;
}

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function nearestLevel(v: number): number {
  let best: number = MIP_LEVELS[0];
  for (const l of MIP_LEVELS) if (Math.abs(l - v) < Math.abs(best - v)) best = l;
  return best;
}

/** Snaps pixels to the 64-colour MIP palette, in place. */
function quantizeToMip(img: ImageData, dither: boolean) {
  const { data, width, height } = img;
  const buf = new Float32Array(width * height * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    buf[j] = data[i];
    buf[j + 1] = data[i + 1];
    buf[j + 2] = data[i + 2];
  }
  const spread = (x: number, y: number, c: number, err: number, f: number) => {
    if (x < 0 || x >= width || y >= height) return;
    buf[(y * width + x) * 3 + c] += err * f;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 3;
      for (let c = 0; c < 3; c++) {
        const old = Math.min(255, Math.max(0, buf[p + c]));
        const q = nearestLevel(old);
        data[(y * width + x) * 4 + c] = q;
        if (dither) {
          const err = old - q;
          spread(x + 1, y, c, err, 7 / 16);
          spread(x - 1, y + 1, c, err, 3 / 16);
          spread(x, y + 1, c, err, 5 / 16);
          spread(x + 1, y + 1, c, err, 1 / 16);
        }
      }
      data[(y * width + x) * 4 + 3] = 255;
    }
  }
}

/** Renders `config.display.backgroundImage` for the configured device. */
export async function renderBackgroundPng(config: LayoutConfig, img: BackgroundImage): Promise<string> {
  const src = await trimmedSource(img.source);
  const box = backgroundImageBox(img, src.height / src.width, config.device);

  const out = document.createElement("canvas");
  out.width = box.width;
  out.height = box.height;
  const ctx = out.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = backgroundFillColor(config);
  ctx.fillRect(0, 0, box.width, box.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.globalAlpha = img.opacity / 100;
  ctx.drawImage(src, 0, 0, box.width, box.height);
  ctx.globalAlpha = 1;

  const pixels = ctx.getImageData(0, 0, box.width, box.height);
  if (DEVICE_SPECS[config.device.id]?.panel === "mip") {
    quantizeToMip(pixels, img.dither);
  } else {
    // Opaque everywhere: the watch has no partial transparency
    for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return out.toDataURL("image/png");
}

/**
 * Reads an uploaded file into a source data URL: SVG is kept as vector,
 * bitmaps are downscaled to SOURCE_MAX_SIDE and stored as PNG (keeps
 * transparency) or JPEG (photos, much smaller).
 */
export async function readImageFile(file: File): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("The file could not be read"));
    r.readAsDataURL(file);
  });
  const el = await loadImage(raw); // throws on a broken or unsupported file
  // readAsDataURL is always base64; SVG stays vector and is rasterised per render
  if (file.type === "image/svg+xml") return raw;
  const k = Math.min(1, SOURCE_MAX_SIDE / Math.max(el.naturalWidth, el.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(el.naturalWidth * k));
  c.height = Math.max(1, Math.round(el.naturalHeight * k));
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(el, 0, 0, c.width, c.height);
  return file.type === "image/png" || file.type === "image/webp" || file.type === "image/gif"
    ? c.toDataURL("image/png")
    : c.toDataURL("image/jpeg", 0.9);
}

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
}

/**
 * Built-in art: the left side of Euler's identity, e^(iπ) + 1, white, in a
 * math-book serif (Cambria Math on Windows; Times-like fallbacks elsewhere).
 * The browser rasterises it with system fonts, so the watch gets pixels.
 */
export function eulerIdentitySvg(): string {
  const font = "'Cambria Math', 'Latin Modern Math', 'STIX Two Math', Cambria, 'Times New Roman', serif";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="700" viewBox="0 0 1600 700">
  <text x="80" y="520" font-family="${font}" font-size="400" fill="#FFFFFF">
    <tspan font-style="italic">e</tspan><tspan font-style="italic" font-size="230" dx="10" dy="-190">iπ</tspan><tspan dx="70" dy="190">+</tspan><tspan dx="70">1</tspan>
  </text>
</svg>`;
  return svgDataUrl(svg);
}

export interface BackgroundArt {
  id: string;
  name: string;
  source: () => string;
  /** Starting settings for this art */
  defaults: Pick<BackgroundImage, "size" | "offsetX" | "offsetY" | "opacity" | "dither">;
}

export const BACKGROUND_ART: BackgroundArt[] = [
  {
    id: "euler",
    name: "Euler's identity",
    source: eulerIdentitySvg,
    defaults: { size: 80, offsetX: 0, offsetY: 0, opacity: 35, dither: false },
  },
];
