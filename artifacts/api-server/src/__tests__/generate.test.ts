// Generator tests: every fixture on every supported watch produces a complete,
// structurally sound Connect IQ project. These run without the SDK; the
// optional sdk.test.ts compiles a few projects with the real monkeyc.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  DEVICE_SPECS,
  LayoutConfigSchema,
  backgroundImageBox,
  pngDataUrlSize,
  FIELD_ICON_SHAPES,
  fieldIconKey,
  fieldIconSvg,
  inlineIconMetrics,
  resolveGarminFont,
} from "@workspace/api-zod";
import { generateProjectFiles, resolveAppId } from "../routes/generate.js";
import { DEVICE_IDS, FIXTURE_NAMES, fixture, forDevice, text } from "./helpers.js";

const REQUIRED_FILES = [
  "monkey.jungle",
  "manifest.xml",
  "source/WatchFace.mc",
  "source/WatchFaceApp.mc",
  "resources/layouts/layout.xml",
  "resources/strings/strings.xml",
  "resources/drawables/drawables.xml",
  "resources/drawables/launcher_icon.png",
];

/** Monkey C with string literals and // comments blanked out */
function codeOnly(src: string): string {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
    } else if (c === '"') {
      i++;
      while (i < src.length && src[i] !== '"') i += src[i] === "\\" ? 2 : 1;
      i++;
      out += '""';
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

function assertBalanced(code: string, label: string) {
  for (const [open, close] of [["{", "}"], ["(", ")"], ["[", "]"]]) {
    let depth = 0;
    for (const ch of code) {
      if (ch === open) depth++;
      if (ch === close) depth--;
      assert.ok(depth >= 0, `${label}: unexpected ${close}`);
    }
    assert.equal(depth, 0, `${label}: unbalanced ${open}${close}`);
  }
}

/** Bare "&" that is not an entity would make the XML invalid */
const BARE_AMPERSAND = /&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/;

function checkProject(name: string, files: Record<string, Uint8Array>, deviceId: string) {
  for (const f of REQUIRED_FILES) assert.ok(files[f]?.length, `${name}: missing ${f}`);

  const manifest = text(files["manifest.xml"]);
  const mc = text(files["source/WatchFace.mc"]);
  const drawables = text(files["resources/drawables/drawables.xml"]);

  // Built for the right watch, as a watch face
  assert.match(manifest, new RegExp(`<iq:product id="${DEVICE_SPECS[deviceId as keyof typeof DEVICE_SPECS].productId}"/>`));
  assert.match(manifest, /type="watchface"/);
  assert.match(manifest, /id="[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"/);

  // Complications need their permission, and only then
  assert.equal(
    manifest.includes("ComplicationSubscriber"),
    mc.includes("using Toybox.Complications;"),
    `${name}: ComplicationSubscriber permission must match Complications use`,
  );

  // XML stays well-formed with user text in it
  for (const [path, data] of Object.entries(files)) {
    if (path.endsWith(".xml")) assert.doesNotMatch(text(data), BARE_AMPERSAND, `${name}: bare & in ${path}`);
  }

  // Every drawable file referenced exists, and every Rez.Drawables used is declared
  for (const [, file] of drawables.matchAll(/filename="([^"]+)"/g)) {
    assert.ok(files[`resources/drawables/${file}`], `${name}: drawables.xml references missing ${file}`);
  }
  const declared = new Set([...drawables.matchAll(/<bitmap id="([^"]+)"/g)].map((m) => m[1]));
  for (const [, id] of mc.matchAll(/Rez\.Drawables\.(\w+)/g)) {
    assert.ok(declared.has(id), `${name}: Rez.Drawables.${id} is not declared`);
  }

  // Monkey C: balanced, every field method called and defined, no JS leftovers
  const code = codeOnly(mc);
  assertBalanced(code, name);
  const called = new Set([...code.matchAll(/\bdrawField(\d+)\(dc\);/g)].map((m) => m[1]));
  const defined = new Set([...code.matchAll(/function drawField(\d+)\(dc\)/g)].map((m) => m[1]));
  assert.deepEqual([...called].sort(), [...defined].sort(), `${name}: drawField calls and definitions differ`);
  assert.doesNotMatch(code, /\b(undefined|NaN|Infinity)\b|\[object Object\]|\$\{/, `${name}: JS value leaked into Monkey C`);
}

describe("fixtures", () => {
  for (const name of FIXTURE_NAMES) {
    test(`${name} validates against the schema`, () => {
      const parsed = LayoutConfigSchema.safeParse(fixture(name));
      assert.ok(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues.slice(0, 3)));
    });
  }
});

describe("every fixture on every watch", () => {
  for (const name of FIXTURE_NAMES) {
    for (const id of DEVICE_IDS) {
      test(`${name} on ${id}`, () => {
        const config = LayoutConfigSchema.parse(forDevice(fixture(name), id));
        checkProject(`${name}@${id}`, generateProjectFiles(config), id);
      });
    }
  }
});

describe("project identity", () => {
  test("generation is deterministic", () => {
    const config = LayoutConfigSchema.parse(fixture("stress"));
    const a = generateProjectFiles(config);
    const b = generateProjectFiles(config);
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort());
    for (const k of Object.keys(a)) assert.deepEqual(a[k], b[k], k);
  });

  test("app id: explicit one is used, otherwise derived from the name", () => {
    const withId = LayoutConfigSchema.parse(fixture("stress"));
    assert.equal(resolveAppId(withId), withId.meta.appId);

    const noId = LayoutConfigSchema.parse(fixture("triweek"));
    delete noId.meta.appId;
    const renamed = { ...noId, meta: { ...noId.meta, name: "Another face" } };
    assert.equal(resolveAppId(noId), resolveAppId(structuredClone(noId)));
    assert.notEqual(resolveAppId(noId), resolveAppId(renamed));
  });

  test("the app name is reduced to plain text for strings.xml", () => {
    // meta.name is `Tom & Jerry <Stress> "q"`: "&" becomes "and", markup and quotes go
    const config = LayoutConfigSchema.parse(fixture("stress"));
    const strings = text(generateProjectFiles(config)["resources/strings/strings.xml"]);
    assert.match(strings, /<string id="AppName">Tom and Jerry Stress q<\/string>/);
  });

  test("an empty name falls back to a default", () => {
    const config = LayoutConfigSchema.parse(fixture("triweek"));
    config.meta.name = "  <>  ";
    const strings = text(generateProjectFiles(config)["resources/strings/strings.xml"]);
    assert.match(strings, /<string id="AppName">FaceForge Watch Face<\/string>/);
  });
});

describe("field icons", () => {
  const stress = () => LayoutConfigSchema.parse(fixture("stress"));

  test("every field with showIcon gets an SVG drawable instead of a text label", () => {
    const config = stress();
    const files = generateProjectFiles(config);
    const mc = text(files["source/WatchFace.mc"]);
    const drawables = text(files["resources/drawables/drawables.xml"]);
    // The old ASCII stand-ins ("HR 72", "BB 80") are gone
    assert.doesNotMatch(mc, /timeValue = "[A-Z0-9]+ " \+ timeValue;/);

    const order = [...config.fields].filter((f) => f.visible).sort((a, b) => a.zIndex - b.zIndex);
    let withIcon = 0;
    order.forEach((f, i) => {
      const key = fieldIconKey(f as never);
      const svg = files[`resources/drawables/field_icon_${i}.svg`];
      assert.equal(!!svg, !!key, `field ${i} (${f.type})`);
      if (!key) return;
      withIcon++;
      assert.match(drawables, new RegExp(`<bitmap id="FieldIcon${i}" filename="field_icon_${i}.svg"/>`));
      assert.match(mc, new RegExp(`fieldIcon${i} = Ui.loadResource\\(Rez.Drawables.FieldIcon${i}\\);`));
      assert.match(mc, new RegExp(`dc.drawBitmap\\([^;]+, fieldIcon${i}\\);`));
      // Drawn in the field's text colour
      assert.ok(text(svg).includes(`stroke="${f.style.color}"`), `${f.type} icon colour`);
    });
    assert.ok(withIcon >= 25, `only ${withIcon} icons in the stress layout`);
  });

  test("icons have a shape for every field type the editor offers them on", () => {
    for (const type of ["HEART_RATE", "STEPS", "CALORIES", "BODY_BATTERY", "STRESS", "SPO2", "FLOORS", "SLEEP_SCORE", "RESPIRATION_RATE", "BLUETOOTH", "DO_NOT_DISTURB"]) {
      assert.ok(FIELD_ICON_SHAPES[type]?.length, type);
      const svg = fieldIconSvg(type, "#FF0000", 20);
      assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="20" height="20" viewBox="0 0 24 24"/);
      // Only the shapes the Connect IQ resource compiler is proven on
      assert.doesNotMatch(svg, /<(rect|line|polyline|polygon|ellipse)\b/);
    }
  });

  test("icon choice: swim/bike/run use the sport stack, hike/ski their own icon", () => {
    assert.equal(fieldIconKey({ type: "HEART_RATE", showIcon: false }), undefined);
    assert.equal(fieldIconKey({ type: "HEART_RATE", showIcon: true }), "HEART_RATE");
    assert.equal(fieldIconKey({ type: "WEEKLY_DISTANCE", showIcon: true, sport: "run" }), undefined);
    assert.equal(fieldIconKey({ type: "WEEKLY_DISTANCE", showIcon: true, sport: "hike" }), "hike");
    assert.equal(fieldIconKey({ type: "WEEKLY_DURATION", showIcon: true, sport: "ski" }), "ski");
    assert.equal(fieldIconKey({ type: "WEEKLY_DISTANCE", showIcon: true, sport: "all" }), "WEEKLY_DISTANCE");
    assert.equal(fieldIconKey({ type: "CUSTOM_TEXT", showIcon: true }), undefined);
  });

  // One heart-rate field at (130, 130), aligned three ways in a 100 px box
  function heartRate(align: "left" | "center" | "right") {
    const config = LayoutConfigSchema.parse(fixture("minimalist"));
    config.fields = [
      {
        id: "hr", type: "HEART_RATE", x: 130, y: 130, width: align === "center" ? undefined : 100,
        zIndex: 1, visible: true, showIcon: true, showZone: false,
        style: { fontSize: 20, fontWeight: "normal", color: "#FF4444", align },
      } as never,
    ];
    const mc = text(generateProjectFiles(config)["source/WatchFace.mc"]);
    const font = resolveGarminFont(config.device.id, 20, false);
    return { mc, ...inlineIconMetrics(font.height), y: 130 };
  }

  test("centred: icon and value form one row centred on x", () => {
    const { mc, size, gap, y } = heartRate("center");
    assert.ok(mc.includes(`var rowLeft = 130 - (${size + gap} + textW) / 2;`));
    assert.ok(mc.includes(`dc.drawBitmap(rowLeft, ${y - Math.round(size / 2)}, fieldIcon0);`));
    assert.match(mc, new RegExp(`dc.drawText\\(rowLeft \\+ ${size + gap}, ${y}, [^,]+, timeValue, Gfx.TEXT_JUSTIFY_LEFT`));
  });

  test("left: the row starts at the box's left edge", () => {
    const { mc, size, gap, y } = heartRate("left");
    assert.ok(mc.includes(`dc.drawBitmap(80, ${y - Math.round(size / 2)}, fieldIcon0);`));
    assert.match(mc, new RegExp(`dc.drawText\\(${80 + size + gap}, ${y}, [^,]+, timeValue, Gfx.TEXT_JUSTIFY_LEFT`));
  });

  test("right: the row ends at the box's right edge", () => {
    const { mc, size, gap, y } = heartRate("right");
    assert.ok(mc.includes(`dc.drawBitmap(${180 - size - gap} - textW, ${y - Math.round(size / 2)}, fieldIcon0);`));
    assert.match(mc, new RegExp(`dc.drawText\\(180, ${y}, [^,]+, timeValue, Gfx.TEXT_JUSTIFY_RIGHT`));
  });
});

describe("background image", () => {
  const withImage = () => LayoutConfigSchema.parse(fixture("bgimage"));

  test("ships the editor's PNG unchanged and draws it at its box", () => {
    const config = withImage();
    const img = config.display.backgroundImage!;
    const files = generateProjectFiles(config);
    const png = files["resources/drawables/background_image.png"];
    assert.deepEqual(Buffer.from(png), Buffer.from(img.png.split(",")[1], "base64"));

    const size = pngDataUrlSize(img.png)!;
    const box = backgroundImageBox(img, size.height / size.width, config.device);
    assert.equal(box.width, size.width, "fixture PNG is rendered for this screen");
    const drawables = text(files["resources/drawables/drawables.xml"]);
    assert.match(drawables, /<bitmap id="BackgroundImage" filename="background_image.png" dithering="none"\/>/);
    const mc = text(files["source/WatchFace.mc"]);
    assert.ok(mc.includes(`dc.drawBitmap(${box.x}, ${box.y}, bgImage);`));
  });

  test("is drawn after the background colour and before the fields", () => {
    const mc = text(generateProjectFiles(withImage())["source/WatchFace.mc"]);
    const update = mc.slice(mc.indexOf("function onUpdate(dc)"));
    const fill = update.indexOf("dc.fillRectangle(0, 0");
    const image = update.indexOf("dc.drawBitmap(");
    const firstField = update.indexOf("drawField0(dc);");
    assert.ok(fill >= 0 && fill < image && image < firstField);
  });

  test("is hidden while asleep only on screens that need burn-in protection", () => {
    const mc = text(generateProjectFiles(withImage())["source/WatchFace.mc"]);
    assert.match(mc, /if \(bgImage != null && !\(isSleeping && burnInProtection\)\)/);
    assert.match(mc, /settings has :requiresBurnInProtection/);
    assert.match(mc, /function onEnterSleep\(\) \{\s+isSleeping = true;/);
    assert.match(mc, /function onExitSleep\(\) \{\s+isSleeping = false;/);
  });

  test("asks monkeyc to rescale a PNG made for another screen", () => {
    const config = LayoutConfigSchema.parse(forDevice(withImage(), "venu3"));
    const img = config.display.backgroundImage!;
    const size = pngDataUrlSize(img.png)!;
    const box = backgroundImageBox(img, size.height / size.width, config.device);
    assert.notEqual(box.width, size.width);
    const files = generateProjectFiles(config);
    // Pixel values, without "px" and without scaleRelativeTo (both fail in monkeyc 9.2)
    assert.match(text(files["resources/drawables/drawables.xml"]), new RegExp(`scaleX="${box.width}" scaleY="${box.height}"/>`));
    assert.ok(text(files["source/WatchFace.mc"]).includes(`dc.drawBitmap(${box.x}, ${box.y}, bgImage);`));
  });

  test("moves with offsetY", () => {
    const config = withImage();
    config.display.backgroundImage!.offsetY = 8;
    const mc = text(generateProjectFiles(config)["source/WatchFace.mc"]);
    // 8% of 260 px = 20.8 px below the 93 px of the centred image (the user's watch)
    assert.ok(mc.includes("dc.drawBitmap(26, 114, bgImage);"));
  });

  test("leaves no trace when absent", () => {
    const config = withImage();
    delete config.display.backgroundImage;
    const files = generateProjectFiles(config);
    assert.equal(files["resources/drawables/background_image.png"], undefined);
    assert.doesNotMatch(text(files["resources/drawables/drawables.xml"]), /BackgroundImage/);
    assert.doesNotMatch(text(files["source/WatchFace.mc"]), /bgImage|isSleeping/);
  });
});
