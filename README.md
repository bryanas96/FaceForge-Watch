# FaceForge Watch

**English** | [Português](README.pt-BR.md)

A visual watch face editor for Garmin watches. You build the layout in the browser by dragging data fields onto the face, and FaceForge generates the Connect IQ project in Monkey C. It also compiles a `.prg` that is ready to install on the watch.

## Features

- **Visual editor:** drag fields onto the face and adjust position, colour, size and progress indicators (bar, arc or ring). The preview uses each watch's real fonts and resolution.
- **Background image:** a picture behind every field. Upload a PNG, JPEG, WebP or SVG, or start from the built-in art (Euler's identity, e<sup>iπ</sup> + 1). Size, position and opacity are adjustable. On 64-colour screens (Forerunner 255, Fenix 7) the preview is already reduced to the watch palette, with optional dithering for photos. On AMOLED watches the image is hidden in always-on mode, to respect Garmin's burn-in limits.
- **Field icons:** 31 icons (heart rate, Body Battery, SpO2, sleep, floors…) drawn beside the value in the field's colour, identical in the preview and on the watch.
- **7 ready-made layouts:** Minimalist, Sport, Triathlete, Tri Week, Outdoor, Health and Race Day.
- **Export `.zip`:** downloads the complete Connect IQ project (manifest, source, resources) to open in VS Code with the Monkey C extension.
- **Compile `.prg`:** the server runs Garmin's compiler and returns a file ready to copy to the watch.
- **Autosave:** the layout is saved in the browser. Corrupted data is repaired on load, and the original is kept as a backup.

### Supported watches

| Watch | Screen |
|---|---|
| Forerunner 165 | 390×390 |
| Forerunner 255 Music | 260×260 |
| Forerunner 265 | 416×416 |
| Forerunner 965 | 454×454 |
| Fenix 7 | 260×260 |
| Fenix 7S | 240×240 |
| Epix Gen 2 | 416×416 |
| Venu 3 | 454×454 |
| Vivoactive 5 | 390×390 |

When you switch watches in the editor, the layout is rescaled to the new screen.

### Data fields

| Group | Fields |
|---|---|
| Time and date | Time, date, alarm, sunrise and sunset |
| Health | Heart rate, SpO2, stress, Body Battery, respiration, Sleep Score, HRV |
| Fitness | Steps, calories, floors, intensity minutes, VO2 max, recovery time, training status, training load |
| Weekly | Weekly distance per sport, weekly duration, weekly goal, race countdown |
| Environment | Weather, temperature, UV index, humidity |
| Device | Battery, notifications, Bluetooth, do not disturb, custom text |

## Running on Windows

### Prerequisites (one time)

1. **[mise](https://mise.jdx.dev)**, which installs Node and Java:
   ```powershell
   mise install node@24 java@temurin-21
   ```
2. **Connect IQ SDK:** install it with Garmin's [SDK Manager](https://developer.garmin.com/connect-iq/sdk/) and download the watch models you plan to use. FaceForge finds the SDK on its own.
3. **Signing key** (only needed for the "Compile .prg" button). The compiler requires an RSA key in PKCS#8 DER format:
   ```bash
   mkdir -p ~/.faceforge
   openssl genrsa -out ~/.faceforge/developer_key.pem 4096
   openssl pkcs8 -topk8 -inform PEM -outform DER -nocrypt \
     -in ~/.faceforge/developer_key.pem -out ~/.faceforge/developer_key.der
   ```
   Keep this key and back it up. It lives outside the repository and identifies your apps.

### Starting the app

From the project folder:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-local.ps1           # install, build and open the browser
powershell -ExecutionPolicy Bypass -File scripts\start-local.ps1 -NoBuild  # start the server only
```

The app opens at **http://localhost:8080**. For safety, it only accepts connections from the same computer.

## Installing on the watch

1. In the editor, pick your watch and click **Compile .prg**.
2. Connect the watch to the computer with the USB cable.
3. Copy the `.prg` into the watch's `GARMIN/Apps` folder.
4. Disconnect and select the watch face on the watch (on a Forerunner: hold UP › Watch Face).

## Where the data comes from

Fields read data from the watch itself. Almost all of them use Connect IQ *Complications* (API 4.2+), with another watch API as a fallback. When a value isn't available on the device, the field shows `--`.

| Data | Source |
|---|---|
| Weekly run and bike distance | Garmin's own weekly totals (match Garmin Connect) |
| Weekly swim, hike and ski; weekly duration and weekly goal | Sum of this week's activities in the watch's history |
| Body Battery, stress, SpO2, respiration, recovery, training status | Complications, falling back to `ActivityMonitor` and `SensorHistory` |

**Garmin limitations:**

- **Sleep Score** requires API 6.0.2. The listed watches are on 5.2, so it shows `--`. The code already tries to read it and will start working on its own if Garmin updates the firmware.
- **HRV, training load and weekly calories** have no API for watch faces.
- **Multisport workouts** (a triathlon recorded as one activity) count as a single activity and are not split into swim, bike and run in the history-based totals.

## Development

This is a pnpm monorepo:

```
artifacts/faceforge     Editor (React + Vite + Tailwind)
artifacts/api-server    Express API: /api/generate (zip), /api/compile (.prg), /api/health
lib/api-zod             Layout schema (Zod) and watch data, shared by the editor and the API
lib/api-spec            OpenAPI specification
scripts/                start-local.ps1 (Windows) and setup-connectiq-sdk.sh (Linux)
```

Key files:

- [lib/api-zod/src/layoutConfig.ts](lib/api-zod/src/layoutConfig.ts): the layout schema. Everything that reaches the generator goes through it.
- [lib/api-zod/src/garminDevices.ts](lib/api-zod/src/garminDevices.ts): resolution, fonts and icons for each watch, plus the geometry of bars and arcs. The editor and the generator use the same values, so the preview matches the watch.
- [lib/api-zod/src/fieldIcons.ts](lib/api-zod/src/fieldIcons.ts): the icons shown beside field values (from [Lucide](https://lucide.dev), ISC). The editor draws them as SVG and the generator exports the same shapes as bitmaps.
- [artifacts/api-server/src/routes/generate.ts](artifacts/api-server/src/routes/generate.ts): the Monkey C generator.

Commands (with Node 24 active, for example inside `mise exec node@24 --`):

```bash
corepack pnpm@10 install
corepack pnpm@10 run typecheck
corepack pnpm@10 --filter @workspace/faceforge --filter @workspace/api-server run build
corepack pnpm@10 run test
```

`test` runs the API tests (`artifacts/api-server/src/__tests__`, a few seconds, no SDK needed): every fixture layout on every watch, hostile inputs, the background image, the HTTP routes and the compile limit. The fixtures in `__tests__/fixtures` are layouts that were compiled with the real SDK. To also compile a few projects with `monkeyc` (about 2 minutes, needs Java and the SDK), set `FACEFORGE_SDK_TESTS=1`.

To work on the editor with hot reload, run the API (`artifacts/api-server`, port 8080) and `pnpm --filter @workspace/faceforge run dev` (port 5173). Vite forwards `/api` to the API.

### Environment variables (optional)

| Variable | Default |
|---|---|
| `PORT` | `8080` (API) / `5173` (Vite) |
| `HOST` | `127.0.0.1` (`0.0.0.0` on Replit) |
| `CONNECTIQ_SDK_PATH` | SDK selected in the SDK Manager; `/opt/connectiq-sdk` on Linux |
| `CONNECTIQ_KEY_PATH` | `~/.faceforge/developer_key.der` |
| `STATIC_DIR` | `artifacts/faceforge/dist/public` |
| `COMPILE_RATE_LIMIT` | `10`: compiles per client per minute (`0` turns it off) |
| `COMPILE_MAX_CONCURRENT` | `2`: compiles running at once, each one is a Java process (`0` turns it off) |
| `TRUST_PROXY` | unset. Behind a reverse proxy, the number of hops (e.g. `1`), so the limit sees the real client IP |

On Linux, `scripts/setup-connectiq-sdk.sh` installs the SDK and generates the key.
