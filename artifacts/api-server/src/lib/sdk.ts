// SDK configuration for Garmin Connect IQ compiler
// Set environment variables to configure the SDK location:
//   CONNECTIQ_SDK_PATH — root of the SDK install (default: /opt/connectiq-sdk)
//   CONNECTIQ_KEY_PATH — path to the .pem developer private key
//                        (default: <SDK>/developer_key/developer_key.pem)
// Run scripts/setup-connectiq-sdk.sh to install the SDK and generate a key.

import { existsSync } from "fs";
import { join } from "path";

export const SDK_PATH = process.env.CONNECTIQ_SDK_PATH ?? "/opt/connectiq-sdk";
export const MONKEYC_BIN = join(SDK_PATH, "bin", "monkeyc");
export const KEY_PATH =
  process.env.CONNECTIQ_KEY_PATH ?? join(SDK_PATH, "developer_key", "developer_key.pem");

export function isSdkAvailable(): boolean {
  return existsSync(MONKEYC_BIN);
}
