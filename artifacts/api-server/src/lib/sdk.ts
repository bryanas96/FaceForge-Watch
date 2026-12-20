// SDK configuration for Garmin Connect IQ compiler
// Environment variables (all optional when the defaults below fit):
//   CONNECTIQ_SDK_PATH — root of the SDK install. Default: on Windows the SDK
//                        selected in the Garmin SDK Manager
//                        (%APPDATA%\Garmin\ConnectIQ\current-sdk.cfg),
//                        elsewhere /opt/connectiq-sdk.
//   CONNECTIQ_KEY_PATH — developer private key in PKCS#8 DER form. Default:
//                        ~/.faceforge/developer_key.der if it exists, else
//                        <SDK>/developer_key/developer_key.der.
//                        monkeyc -y rejects PEM keys ("Unable to decode key").
// monkeyc runs on Java: `java` must be on PATH (or JAVA_HOME set).
// Run scripts/setup-connectiq-sdk.sh (Linux) to install the SDK and generate a key.

import { existsSync, readFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";

const IS_WINDOWS = process.platform === "win32";

function defaultSdkPath(): string {
  if (IS_WINDOWS && process.env["APPDATA"]) {
    const cfg = join(process.env["APPDATA"], "Garmin", "ConnectIQ", "current-sdk.cfg");
    if (existsSync(cfg)) {
      const dir = readFileSync(cfg, "utf8").trim().replace(/[\\/]+$/, "");
      if (dir) return dir;
    }
  }
  return "/opt/connectiq-sdk";
}

function defaultKeyPath(sdkPath: string): string {
  const userKey = join(homedir(), ".faceforge", "developer_key.der");
  if (existsSync(userKey)) return userKey;
  return join(sdkPath, "developer_key", "developer_key.der");
}

export const SDK_PATH = process.env["CONNECTIQ_SDK_PATH"] ?? defaultSdkPath();
export const MONKEYC_BIN = join(SDK_PATH, "bin", IS_WINDOWS ? "monkeyc.bat" : "monkeyc");
export const KEY_PATH = process.env["CONNECTIQ_KEY_PATH"] ?? defaultKeyPath(SDK_PATH);

export function isSdkAvailable(): boolean {
  return existsSync(MONKEYC_BIN);
}

/**
 * Command line for running monkeyc with execFile. On Windows monkeyc is a
 * .bat file, which Node will not execute directly, so it goes through
 * cmd.exe with each argument quoted (Windows paths cannot contain quotes).
 */
export function monkeycCommand(args: string[]): {
  file: string;
  args: string[];
  windowsVerbatimArguments?: boolean;
} {
  if (!IS_WINDOWS) return { file: MONKEYC_BIN, args };
  const quoted = [MONKEYC_BIN, ...args].map((a) => `"${a}"`).join(" ");
  return { file: "cmd.exe", args: ["/d", "/s", "/c", `"${quoted}"`], windowsVerbatimArguments: true };
}
