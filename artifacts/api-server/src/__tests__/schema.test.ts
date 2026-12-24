// Schema tests: everything in a layout ends up in generated Monkey C or XML,
// so values that could break out of a literal, a comment or a tag must be
// rejected before the generator sees them.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { LayoutConfigSchema, pngDataUrlSize, type LayoutConfig } from "@workspace/api-zod";
import { fixture } from "./helpers.js";

const NL = String.fromCharCode(10);
const TAB = String.fromCharCode(9);
const NUL = String.fromCharCode(0);
const LINE_SEPARATOR = String.fromCharCode(0x2028);

type Cfg = any; // hostile values are deliberately outside the types

const base = (): Cfg => fixture("triweek");
const bg = (): Cfg => fixture("bgimage");
function mutate(make: () => Cfg, fn: (c: Cfg) => void): Cfg {
  const c = make();
  fn(c);
  return c;
}
const fieldOf = (c: Cfg, type: string) => c.fields.find((f: Cfg) => f.type === type);
function withField(field: Cfg): Cfg {
  const c = base();
  c.fields.push({ id: "hostile", x: 130, y: 130, zIndex: 9, visible: true, style: { fontSize: 14, fontWeight: "normal", color: "#FFFFFF", align: "center" }, ...field });
  return c;
}
function pngWithWidth(png: string, width: number): string {
  const b = Buffer.from(png.split(",")[1], "base64");
  b.writeUInt32BE(width, 16);
  return `data:image/png;base64,${b.toString("base64")}`;
}

const HOSTILE: [string, Cfg][] = [
  ["colour with code", mutate(base, (c) => (fieldOf(c, "TIME").style.color = "#);x=1;//"))],
  ["3-digit colour", mutate(base, (c) => (fieldOf(c, "TIME").style.color = "#fff"))],
  ["named colour", mutate(base, (c) => (fieldOf(c, "TIME").style.color = "red"))],
  ["background colour with code", mutate(base, (c) => (c.display.background = { type: "solid", color: "#000000);" }))],
  ["accent colour", mutate(base, (c) => (c.display.accentColor = "#12345g"))],
  ["name with newline", mutate(base, (c) => (c.meta.name = `Tri${NL}Week`))],
  ["name with line separator", mutate(base, (c) => (c.meta.name = `Tri${LINE_SEPARATOR}Week`))],
  ["name with NUL", mutate(base, (c) => (c.meta.name = `Tri${NUL}`))],
  ["name too long", mutate(base, (c) => (c.meta.name = "x".repeat(65)))],
  ["createdAt closing a comment", mutate(base, (c) => (c.meta.createdAt = `2026${NL}*/ evil(); /*`))],
  ["field id with newline", mutate(base, (c) => (c.fields[0].id = `a${NL}b`))],
  ["field id closing a comment", mutate(base, (c) => (c.fields[0].id = "a*/b"))],
  ["prefix with newline", mutate(base, (c) => (fieldOf(c, "TIME").style.prefix = `a${NL}`))],
  ["suffix too long", mutate(base, (c) => (fieldOf(c, "TIME").style.suffix = "x".repeat(17)))],
  ["date format with newline", mutate(base, (c) => (fieldOf(c, "DATE").format = `DD${NL}`))],
  ["custom text with tab", withField({ type: "CUSTOM_TEXT", text: `a${TAB}b` })],
  ["custom text too long", withField({ type: "CUSTOM_TEXT", text: "x".repeat(121) })],
  ["countdown on 30 Feb", withField({ type: "COUNTDOWN", targetDate: "2026-02-30", label: "Race", format: "days" })],
  ["countdown date with code", withField({ type: "COUNTDOWN", targetDate: "2026-01-01);x(", label: "Race", format: "days" })],
  ["countdown label with newline", withField({ type: "COUNTDOWN", targetDate: "2026-01-01", label: `Race${NL}`, format: "days" })],
  ["coordinate 1e21", mutate(base, (c) => (c.fields[0].x = 1e21))],
  ["coordinate NaN", mutate(base, (c) => (c.fields[0].y = NaN))],
  ["font size 0", mutate(base, (c) => (c.fields[0].style.fontSize = 0))],
  ["huge device width", mutate(base, (c) => (c.device.width = 100000))],
  ["app id not a UUID", mutate(base, (c) => (c.meta.appId = `x${NL}`))],
  ["65 fields", mutate(base, (c) => (c.fields = Array.from({ length: 65 }, (_, i) => ({ ...c.fields[0], id: `f${i}` }))))],
  ["background image that is not a PNG", mutate(bg, (c) => (c.display.backgroundImage.png = `data:image/png;base64,${"A".repeat(36)}`))],
  ["background image SVG as PNG", mutate(bg, (c) => (c.display.backgroundImage.png = c.display.backgroundImage.source))],
  ["background image 5000 px wide", mutate(bg, (c) => (c.display.backgroundImage.png = pngWithWidth(c.display.backgroundImage.png, 5000)))],
  ["background image too long", mutate(bg, (c) => (c.display.backgroundImage.png = `data:image/png;base64,${"A".repeat(1_400_000)}`))],
  ["background image javascript: source", mutate(bg, (c) => (c.display.backgroundImage.source = "javascript:alert(1)"))],
  ["background image size 0", mutate(bg, (c) => (c.display.backgroundImage.size = 0))],
  ["background image offset 99", mutate(bg, (c) => (c.display.backgroundImage.offsetX = 99))],
  ["background image name with newline", mutate(bg, (c) => (c.display.backgroundImage.name = `a${NL}b`))],
];

describe("hostile layouts are rejected", () => {
  test("the untouched fixtures are accepted", () => {
    assert.ok(LayoutConfigSchema.safeParse(base()).success);
    assert.ok(LayoutConfigSchema.safeParse(bg()).success);
  });
  for (const [name, cfg] of HOSTILE) {
    test(name, () => {
      assert.equal(LayoutConfigSchema.safeParse(cfg).success, false);
    });
  }
});

describe("pngDataUrlSize", () => {
  test("reads the size from the PNG header", () => {
    const img = (fixture("bgimage") as LayoutConfig).display.backgroundImage!;
    assert.deepEqual(pngDataUrlSize(img.png), { width: 208, height: 74 });
  });
  test("returns null for anything else", () => {
    assert.equal(pngDataUrlSize("data:image/png;base64,AAAA"), null);
    assert.equal(pngDataUrlSize("no comma"), null);
    assert.equal(pngDataUrlSize("data:image/png;base64,!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!"), null);
  });
});
