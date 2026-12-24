#!/usr/bin/env bash
set -euo pipefail

# Published in July 2024, independently of the live release service:
# https://github.com/adoptium/containers/blob/0327d46f70b892afeaa402a97507a1b103fb84f7/22/jdk/ubuntu/jammy/Dockerfile
sha=05cd9359dacb1a1730f7c54f57e0fed47942a5292eb56a3a0ee6b13b87457a43
name=OpenJDK22U-jdk_x64_linux_hotspot_22.0.2_9.tar.gz
archive=${RUNNER_TEMP:?}/temurin-22.tar.gz

verified() {
  [[ -f "$1" && ! -L "$1" ]] &&
    printf '%s  %s\n' "$sha" "$1" | sha256sum --check --status
}

# Cache entries and mirrors are untrusted. Never extract a partial download,
# an outage page returned as HTTP 200, or even a different build of 22.0.2.
fetch() {
  local route=$1 url=$2
  shift 2
  if curl --fail --silent --show-error --location --proto '=https' \
      --connect-timeout 10 --max-time 150 --max-filesize 205853101 \
      --output "$partial" "$@" -- "$url" && verified "$partial"; then
    mv -fT -- "$partial" "$archive" || return 1
    echo "Verified Temurin 22.0.2+9 from $route"
    return 0
  fi
  echo "::warning::No verified JDK from $route" >&2
  return 1
}

if verified "$archive"; then
  echo "Verified cached Temurin 22.0.2+9"
else
  partial=$(mktemp "$RUNNER_TEMP/temurin-archive.XXXXXXXX")
  trap 'rm -f -- "$partial"' EXIT
  if ! fetch release "https://github.com/adoptium/temurin22-binaries/releases/download/jdk-22.0.2%2B9/$name" &&
     ! { [[ -n "${JDK_MIRROR:-}" ]] && fetch mirror "$JDK_MIRROR"; } &&
     ! fetch asset https://api.github.com/repos/adoptium/temurin22-binaries/releases/assets/180186954 \
        --header 'Accept: application/octet-stream'; then
    echo "::error::Cannot obtain Temurin 22.0.2+9 matching SHA-256 $sha" >&2
    exit 1
  fi
fi

jdk=$(mktemp -d "$RUNNER_TEMP/temurin.XXXXXXXX")
tar -xzf "$archive" --strip-components=1 --no-same-owner -C "$jdk"
grep -Fx 'IMPLEMENTOR_VERSION="Temurin-22.0.2+9"' "$jdk/release"
test "$("$jdk/bin/java" -version 2>&1 | head -1 | cut -d '"' -f2)" = 22.0.2
test "$("$jdk/bin/javac" -version)" = "javac 22.0.2"
test "$("$jdk/bin/jlink" --version)" = 22.0.2
printf 'JAVA_HOME=%s\nJAVA_HOME_22_X64=%s\n' "$jdk" "$jdk" >> "$GITHUB_ENV"
echo "$jdk/bin" >> "$GITHUB_PATH"
