#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ANDROID_DIR="$SCRIPT_DIR/android"
KEYSTORE_DIR="$SCRIPT_DIR/keystore"
OUT_DIR="$SCRIPT_DIR/apk"
KEYSTORE_FILE="$KEYSTORE_DIR/dzone-release.jks"
SIGNING_PROPS="$KEYSTORE_DIR/signing.properties"

export ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"

if [ -z "${JAVA_HOME:-}" ] && [ -d "/usr/lib/jvm/java-21-openjdk-amd64" ]; then
  export JAVA_HOME="/usr/lib/jvm/java-21-openjdk-amd64"
fi

mkdir -p "$KEYSTORE_DIR" "$OUT_DIR"

# Generate a local signing keystore if one does not exist (gitignored).
# Users replacing it with their own Play Store keystore can drop it into mobile/keystore/.
if [ ! -f "$KEYSTORE_FILE" ] || [ ! -f "$SIGNING_PROPS" ]; then
  echo "Generating local release keystore at $KEYSTORE_FILE ..."
  PASS="${DZONE_KEYSTORE_PASSWORD:-dzone2026android}"
  keytool -genkeypair -v \
    -keystore "$KEYSTORE_FILE" \
    -alias dzone_release \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass "$PASS" \
    -keypass "$PASS" \
    -dname "CN=D-Zone Marketplace, OU=Mobile, O=D-Zone, L=India, C=IN" \
    >/dev/null 2>&1

  cat > "$SIGNING_PROPS" <<EOF
storeFile=dzone-release.jks
storePassword=$PASS
keyAlias=dzone_release
keyPassword=$PASS
EOF
fi

echo "sdk.dir=$ANDROID_HOME" > "$ANDROID_DIR/local.properties"

echo "Building signed release APK..."
(
  cd "$ANDROID_DIR"
  gradle --no-daemon assembleRelease
)

BUILT_APK="$ANDROID_DIR/app/build/outputs/apk/release/app-release.apk"
TARGET_APK="$OUT_DIR/D-Zone-Marketplace.apk"

cp -f "$BUILT_APK" "$TARGET_APK"

APKSIGNER="$(find "$ANDROID_HOME/build-tools" -name apksigner 2>/dev/null | sort -V | tail -n 1 || true)"
if [ -n "$APKSIGNER" ]; then
  echo "Verifying APK signature with $APKSIGNER ..."
  "$APKSIGNER" verify --verbose "$TARGET_APK" | head -n 12
fi

ls -lh "$TARGET_APK"
echo "APK_BUILD_OK: $TARGET_APK"
