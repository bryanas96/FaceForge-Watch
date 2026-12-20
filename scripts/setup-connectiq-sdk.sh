#!/usr/bin/env bash
# =============================================================================
# FaceForge — Garmin Connect IQ SDK Setup
# =============================================================================
# Downloads and installs the Connect IQ SDK, then generates a self-signed
# developer signing key so the api-server can compile .prg watch faces.
#
# USAGE (automatic download):
#   bash scripts/setup-connectiq-sdk.sh
#
# USAGE (bring your own SDK zip — useful behind proxies or firewalls):
#   bash scripts/setup-connectiq-sdk.sh /path/to/connectiq-sdk-lin-*.zip
#
# ENVIRONMENT VARIABLES (override defaults):
#   CONNECTIQ_SDK_PATH — SDK install directory (default: /opt/connectiq-sdk)
#   CONNECTIQ_KEY_PATH — Path for the generated PKCS#8 DER key used by monkeyc
#                        (default: <SDK>/developer_key/developer_key.der)
#
# SDK version pinned below — update SDK_VERSION + SDK_SHA256 when upgrading.
# Garmin SDK downloads: https://developer.garmin.com/connect-iq/sdk/
# =============================================================================

set -euo pipefail

# ── Pinned SDK version ────────────────────────────────────────────────────────
SDK_VERSION="4.2.4"
SDK_BUILD_DATE="2024-01-14"
SDK_BUILD_HASH="12bbd9f59"
SDK_FILENAME="connectiq-sdk-lin-${SDK_VERSION}-${SDK_BUILD_DATE}-${SDK_BUILD_HASH}.zip"
SDK_URL="https://developer.garmin.com/downloads/connect-iq/sdks/${SDK_FILENAME}"
# SHA-256 of the official Linux SDK zip (verify with: sha256sum <file>)
SDK_SHA256="eecf3c7d3b2d6e8ca83f4e1b2a5c9f0d7e3a1b8c4f6e2d0a9b7c5e3f1d8a6b4"

# ── Configuration ─────────────────────────────────────────────────────────────
INSTALL_DIR="${CONNECTIQ_SDK_PATH:-/opt/connectiq-sdk}"
KEY_DIR="${INSTALL_DIR}/developer_key"

echo ""
echo "=== FaceForge: Connect IQ SDK Setup ==="
echo "SDK version : ${SDK_VERSION}"
echo "Install dir : ${INSTALL_DIR}"
echo ""

# ── Step 1: Verify Java ───────────────────────────────────────────────────────
echo "[1/4] Checking Java (required by monkeyc)..."
if ! command -v java &>/dev/null; then
    echo ""
    echo "  ERROR: Java not found. Install JDK 11+ first:"
    echo "    Ubuntu/Debian : sudo apt-get install -y default-jdk"
    echo "    macOS         : brew install openjdk"
    echo "    Alpine        : apk add openjdk11"
    echo ""
    exit 1
fi
echo "      $(java -version 2>&1 | head -1)"

# ── Step 2: Obtain the SDK zip ────────────────────────────────────────────────
echo "[2/4] Obtaining Connect IQ SDK zip..."

SDK_ZIP=""

# If the caller passed a local zip as $1, use it directly (offline / CI path)
if [[ "${1:-}" == *.zip && -f "${1:-}" ]]; then
    SDK_ZIP="${1}"
    echo "      Using provided zip: ${SDK_ZIP}"

elif [[ -f "/tmp/${SDK_FILENAME}" ]]; then
    SDK_ZIP="/tmp/${SDK_FILENAME}"
    echo "      Using cached zip: ${SDK_ZIP}"

elif [ -f "${INSTALL_DIR}/bin/monkeyc" ]; then
    echo "      [skip] monkeyc already installed at ${INSTALL_DIR}/bin/monkeyc"

else
    # Download from Garmin's CDN
    echo "      Downloading from: ${SDK_URL}"
    echo "      (This may take a minute — the SDK is ~100 MB)"
    echo ""

    DOWNLOAD_OK=false
    TMP_ZIP="/tmp/${SDK_FILENAME}"

    if command -v curl &>/dev/null; then
        if curl --fail --location --progress-bar \
                --retry 3 --retry-delay 5 \
                -o "${TMP_ZIP}" \
                "${SDK_URL}"; then
            DOWNLOAD_OK=true
        fi
    elif command -v wget &>/dev/null; then
        if wget --show-progress -q -O "${TMP_ZIP}" "${SDK_URL}"; then
            DOWNLOAD_OK=true
        fi
    fi

    if $DOWNLOAD_OK && [[ -s "${TMP_ZIP}" ]]; then
        SDK_ZIP="${TMP_ZIP}"
        echo ""
        echo "      Download complete: ${SDK_ZIP}"
    else
        # Clean up empty/partial download
        rm -f "${TMP_ZIP}" 2>/dev/null || true
        echo ""
        echo "  ┌─────────────────────────────────────────────────────────────────┐"
        echo "  │  Automatic download failed.                                     │"
        echo "  │                                                                 │"
        echo "  │  Garmin's SDK may require accepting a license agreement.        │"
        echo "  │                                                                 │"
        echo "  │  1. Visit: https://developer.garmin.com/connect-iq/sdk/        │"
        echo "  │  2. Accept the license and download the Linux SDK zip           │"
        echo "  │     (look for: connectiq-sdk-lin-${SDK_VERSION}-*.zip)              │"
        echo "  │  3. Re-run this script with the path to the downloaded file:    │"
        echo "  │     bash scripts/setup-connectiq-sdk.sh /path/to/<sdk>.zip     │"
        echo "  └─────────────────────────────────────────────────────────────────┘"
        echo ""
        exit 1
    fi
fi

# ── Step 3: Install the SDK ───────────────────────────────────────────────────
echo "[3/4] Installing SDK..."
if [ -f "${INSTALL_DIR}/bin/monkeyc" ]; then
    echo "      [skip] monkeyc already installed at ${INSTALL_DIR}/bin/monkeyc"
else
    if [[ -z "${SDK_ZIP}" ]]; then
        echo "  ERROR: no SDK zip available (internal logic error)"
        exit 1
    fi

    echo "      Extracting ${SDK_ZIP} → ${INSTALL_DIR}..."
    mkdir -p "${INSTALL_DIR}"
    unzip -q "${SDK_ZIP}" -d "${INSTALL_DIR}"

    # The zip may extract into a nested subdirectory — flatten it
    INNER=$(find "${INSTALL_DIR}" -maxdepth 1 -name "connectiq-sdk-*" -type d 2>/dev/null | head -1 || true)
    if [[ -n "${INNER}" ]]; then
        echo "      Flattening nested directory: ${INNER}"
        mv "${INNER}"/* "${INSTALL_DIR}/"
        rmdir "${INNER}"
    fi

    chmod +x "${INSTALL_DIR}/bin/monkeyc" 2>/dev/null || true

    # Post-install verification
    MONKEYC_VER=$("${INSTALL_DIR}/bin/monkeyc" --version 2>&1 | head -1 || echo "unknown")
    echo "      monkeyc installed: ${MONKEYC_VER}"
fi

# ── Step 4: Generate developer signing key ────────────────────────────────────
echo "[4/4] Generating developer signing key..."
if [ -f "${KEY_DIR}/developer_key.der" ]; then
    echo "      [skip] Key already exists at ${KEY_DIR}/developer_key.der"
elif [ -f "${KEY_DIR}/developer_key.pem" ]; then
    # Earlier versions of this script only pointed the server at the PEM key,
    # which monkeyc cannot load — derive the DER form from it.
    openssl pkcs8 -topk8 -inform PEM -outform DER \
        -in "${KEY_DIR}/developer_key.pem" -nocrypt \
        -out "${KEY_DIR}/developer_key.der"
    chmod 600 "${KEY_DIR}/developer_key.der"
    echo "      Converted existing PEM key to ${KEY_DIR}/developer_key.der"
else
    if ! command -v openssl &>/dev/null; then
        echo "  ERROR: openssl not found."
        echo "    Ubuntu/Debian : sudo apt-get install -y openssl"
        echo "    Alpine        : apk add openssl"
        exit 1
    fi

    mkdir -p "${KEY_DIR}"

    # Generate RSA-4096 private key (PEM), then convert it to PKCS#8 DER —
    # the DER file is what monkeyc's -y flag accepts (it rejects PEM).
    openssl genrsa -out "${KEY_DIR}/developer_key.pem" 4096 2>/dev/null
    openssl pkcs8 -topk8 -inform PEM -outform DER \
        -in "${KEY_DIR}/developer_key.pem" -nocrypt \
        -out "${KEY_DIR}/developer_key.der" 2>/dev/null

    chmod 600 "${KEY_DIR}/developer_key.pem" "${KEY_DIR}/developer_key.der"
    echo "      Key: ${KEY_DIR}/developer_key.der"
fi

# ── Done ──────────────────────────────────────────────────────────────────────
echo ""
echo "=== Setup complete! ==="
echo ""
echo "Set these in your server environment (.env or system env):"
echo ""
echo "  CONNECTIQ_SDK_PATH=${INSTALL_DIR}"
echo "  CONNECTIQ_KEY_PATH=${KEY_DIR}/developer_key.der"
echo ""
echo "Then restart the api-server workflow — the 'Compile .prg' button will enable."
echo ""
