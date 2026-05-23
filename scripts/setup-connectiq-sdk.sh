#!/usr/bin/env bash
# =============================================================================
# FaceForge — Garmin Connect IQ SDK Setup
# =============================================================================
# Installs the Connect IQ SDK and generates a self-signed developer signing key.
#
# USAGE:
#   bash scripts/setup-connectiq-sdk.sh [SDK_TARBALL_PATH]
#
# ARGUMENTS:
#   SDK_TARBALL_PATH — Path to the Connect IQ Linux SDK .zip file.
#                      Download from: https://developer.garmin.com/connect-iq/sdk/
#                      Accept the license agreement, then download the Linux tarball.
#
# ENVIRONMENT VARIABLES (override defaults):
#   CONNECTIQ_SDK_PATH — SDK install directory (default: /opt/connectiq-sdk)
#   CONNECTIQ_KEY_PATH — Path for generated .pem key
#                        (default: <SDK>/developer_key/developer_key.pem)
#
# PINNED SDK VERSION: 4.2.4 (latest stable as of 2024)
# Re-run after upgrading by removing the install dir: rm -rf /opt/connectiq-sdk
# =============================================================================

set -euo pipefail

INSTALL_DIR="${CONNECTIQ_SDK_PATH:-/opt/connectiq-sdk}"
KEY_DIR="${INSTALL_DIR}/developer_key"

echo ""
echo "=== FaceForge: Connect IQ SDK Setup ==="
echo "Install directory: ${INSTALL_DIR}"
echo ""

# ── Step 1: Verify Java is available ─────────────────────────────────────────
echo "[1/3] Checking Java (required by monkeyc)..."
if ! command -v java &>/dev/null; then
    echo "ERROR: Java not found. Install JDK 11+ first:"
    echo "  Ubuntu/Debian: sudo apt-get install default-jdk"
    echo "  macOS:         brew install openjdk"
    exit 1
fi
JAVA_VERSION=$(java -version 2>&1 | head -1)
echo "      Found: ${JAVA_VERSION}"

# ── Step 2: Install SDK ───────────────────────────────────────────────────────
echo "[2/3] Installing Connect IQ SDK..."
if [ -f "${INSTALL_DIR}/bin/monkeyc" ]; then
    echo "      [skip] monkeyc already installed at ${INSTALL_DIR}/bin/monkeyc"
else
    SDK_TARBALL="${1:-}"
    if [ -z "${SDK_TARBALL}" ]; then
        echo ""
        echo "  ERROR: SDK tarball not provided and monkeyc not found."
        echo ""
        echo "  1. Download the Connect IQ Linux SDK zip from:"
        echo "     https://developer.garmin.com/connect-iq/sdk/"
        echo "     (look for 'connectiq-sdk-lin-4.x.x-*.zip')"
        echo ""
        echo "  2. Re-run this script with the path to the downloaded file:"
        echo "     bash scripts/setup-connectiq-sdk.sh /path/to/connectiq-sdk-lin-*.zip"
        echo ""
        exit 1
    fi

    if [ ! -f "${SDK_TARBALL}" ]; then
        echo "ERROR: File not found: ${SDK_TARBALL}"
        exit 1
    fi

    echo "      Extracting ${SDK_TARBALL} → ${INSTALL_DIR}..."
    mkdir -p "${INSTALL_DIR}"
    unzip -q "${SDK_TARBALL}" -d "${INSTALL_DIR}"

    # The zip may extract into a nested subdirectory — flatten it
    INNER=$(find "${INSTALL_DIR}" -maxdepth 1 -name "connectiq-sdk-*" -type d 2>/dev/null || true)
    if [ -n "${INNER}" ]; then
        echo "      Flattening nested directory: ${INNER}"
        mv "${INNER}"/* "${INSTALL_DIR}/"
        rmdir "${INNER}"
    fi

    chmod +x "${INSTALL_DIR}/bin/monkeyc" 2>/dev/null || true
    echo "      SDK installed. monkeyc: ${INSTALL_DIR}/bin/monkeyc"
fi

# ── Step 3: Generate developer signing key ────────────────────────────────────
echo "[3/3] Generating developer signing key..."
if [ -f "${KEY_DIR}/developer_key.pem" ]; then
    echo "      [skip] Key already exists at ${KEY_DIR}/developer_key.pem"
else
    if ! command -v openssl &>/dev/null; then
        echo "ERROR: openssl not found. Install it first:"
        echo "  Ubuntu/Debian: sudo apt-get install openssl"
        exit 1
    fi

    mkdir -p "${KEY_DIR}"

    # Generate a 4096-bit RSA private key (PEM) — used by monkeyc -y flag
    openssl genrsa -out "${KEY_DIR}/developer_key.pem" 4096 2>/dev/null
    # Also export as DER (not needed by monkeyc but useful for reference)
    openssl pkcs8 -topk8 -inform PEM -outform DER \
        -in "${KEY_DIR}/developer_key.pem" -nocrypt \
        -out "${KEY_DIR}/developer_key.der" 2>/dev/null

    chmod 600 "${KEY_DIR}/developer_key.pem" "${KEY_DIR}/developer_key.der"
    echo "      Key generated at ${KEY_DIR}/developer_key.pem"
fi

# ── Done ──────────────────────────────────────────────────────────────────────
echo ""
echo "=== Setup complete! ==="
echo ""
echo "Add these to your server environment (.env or system env):"
echo ""
echo "  CONNECTIQ_SDK_PATH=${INSTALL_DIR}"
echo "  CONNECTIQ_KEY_PATH=${KEY_DIR}/developer_key.pem"
echo ""
echo "Then restart the api-server workflow."
echo ""
echo "Verify the SDK works:"
echo "  ${INSTALL_DIR}/bin/monkeyc --version"
echo ""
