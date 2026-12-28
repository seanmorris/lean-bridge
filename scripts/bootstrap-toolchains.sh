#!/usr/bin/env bash

set -euo pipefail

LEAN_WASM_PROJECT_ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
LEAN_WASM_TOOLCHAINS="$LEAN_WASM_PROJECT_ROOT/.toolchains"
LEAN_WASM_DOWNLOADS="$LEAN_WASM_TOOLCHAINS/downloads"

ELAN_VERSION=v4.2.3
ELAN_ARCHIVE=elan-x86_64-unknown-linux-gnu.tar.gz
ELAN_URL="https://github.com/leanprover/elan/releases/download/$ELAN_VERSION/$ELAN_ARCHIVE"
ELAN_API_URL=https://api.github.com/repos/leanprover/elan/releases/assets/441516216
ELAN_SHA256=df0b2b3a439961ffcbb3985214365ffe40f49bc871df04dff268c7d8e21ca8b2
LEAN_TOOLCHAIN=leanprover/lean4:v4.37.1
LEAN_COMMIT=6be762c4573d467cf3159beda61a8e74cc269a36
LEAN_ARCHIVE=lean-4.37.1-linux.tar.zst
LEAN_ARCHIVE_URL="https://github.com/leanprover/lean4/releases/download/v4.37.1/$LEAN_ARCHIVE"
LEAN_ARCHIVE_API_URL=https://api.github.com/repos/leanprover/lean4/releases/assets/896056344
LEAN_ARCHIVE_SHA256=dd354d8f12414de3ca9c53290c70c38f4272bd6d6c9b659da24fd3438873bea1
EMSDK_VERSION=6.0.6
EMSDK_COMMIT=9981799f744be74ac67b1c1813ff172f63be0630
WASM_TOOLS_VERSION=1.245.1
WASM_TOOLS_ARCHIVE=wasm-tools-$WASM_TOOLS_VERSION-x86_64-linux.tar.gz
WASM_TOOLS_URL="https://github.com/bytecodealliance/wasm-tools/releases/download/v$WASM_TOOLS_VERSION/$WASM_TOOLS_ARCHIVE"
WASM_TOOLS_API_URL=https://api.github.com/repos/bytecodealliance/wasm-tools/releases/assets/355005589
WASM_TOOLS_SHA256=b171e20fd107e63e89ef6c936b5581597666a086af677d7818de92b7cdd5a86d
WABT_VERSION=1.0.41
WABT_ARCHIVE=wabt-$WABT_VERSION-linux-x64.tar.gz
WABT_URL="https://github.com/WebAssembly/wabt/releases/download/$WABT_VERSION/$WABT_ARCHIVE"
WABT_API_URL=https://api.github.com/repos/WebAssembly/wabt/releases/assets/414470153
WABT_SHA256=83f8122e924745fcd70636e3594bc01c4c47f2d4c8f3c63b5d70d3f83a482677
LEAN_SOURCE_URL=https://github.com/leanprover/lean4.git
LEAN_SOURCE_DIR="$LEAN_WASM_TOOLCHAINS/lean4-src"

mkdir -p "$LEAN_WASM_DOWNLOADS" "$LEAN_WASM_TOOLCHAINS/elan-installer"

download_archive() {
  local url="$1"
  local api_url="$2"
  local destination="$3"
  local partial="$destination.part"
  if ! curl --fail --location --silent --show-error \
      --retry 5 --retry-all-errors --retry-delay 2 --retry-max-time 300 \
      --connect-timeout 30 --max-time 600 --remove-on-error \
      "$url" -o "$partial"; then
    echo "Primary release URL failed; trying the pinned GitHub asset API route" >&2
    curl --fail --location --silent --show-error \
      --header 'Accept: application/octet-stream' \
      --retry 5 --retry-all-errors --retry-delay 2 --retry-max-time 300 \
      --connect-timeout 30 --max-time 600 --remove-on-error \
      "$api_url" -o "$partial"
  fi
  mv "$partial" "$destination"
}

install_wasm_tools() {
  if [[ ! -f "$LEAN_WASM_DOWNLOADS/$WASM_TOOLS_ARCHIVE" ]]; then
    download_archive "$WASM_TOOLS_URL" "$WASM_TOOLS_API_URL" \
      "$LEAN_WASM_DOWNLOADS/$WASM_TOOLS_ARCHIVE"
  fi
  printf '%s  %s\n' "$WASM_TOOLS_SHA256" "$LEAN_WASM_DOWNLOADS/$WASM_TOOLS_ARCHIVE" | sha256sum -c -
  if [[ ! -x "$LEAN_WASM_TOOLCHAINS/wasm-tools/bin/wasm-tools" ]] || \
    [[ "$("$LEAN_WASM_TOOLCHAINS/wasm-tools/bin/wasm-tools" --version)" != "wasm-tools $WASM_TOOLS_VERSION "* ]]; then
    mkdir -p "$LEAN_WASM_TOOLCHAINS/wasm-tools/bin"
    tar -xzf "$LEAN_WASM_DOWNLOADS/$WASM_TOOLS_ARCHIVE" \
      --strip-components=1 \
      -C "$LEAN_WASM_TOOLCHAINS/wasm-tools/bin" \
      "${WASM_TOOLS_ARCHIVE%.tar.gz}/wasm-tools"
  fi
  "$LEAN_WASM_TOOLCHAINS/wasm-tools/bin/wasm-tools" --version
}

if [[ "${1:-}" == "--wasm-tools-only" ]]; then
  install_wasm_tools
  exit 0
fi

if [[ ! -f "$LEAN_WASM_DOWNLOADS/$ELAN_ARCHIVE" ]]; then
  download_archive "$ELAN_URL" "$ELAN_API_URL" \
    "$LEAN_WASM_DOWNLOADS/$ELAN_ARCHIVE"
fi
printf '%s  %s\n' "$ELAN_SHA256" "$LEAN_WASM_DOWNLOADS/$ELAN_ARCHIVE" | sha256sum -c -

if [[ ! -x "$LEAN_WASM_TOOLCHAINS/elan-installer/elan-init" ]]; then
  tar -xzf "$LEAN_WASM_DOWNLOADS/$ELAN_ARCHIVE" -C "$LEAN_WASM_TOOLCHAINS/elan-installer"
fi

export ELAN_HOME="$LEAN_WASM_TOOLCHAINS/elan"
if [[ ! -x "$ELAN_HOME/bin/elan" ]]; then
  "$LEAN_WASM_TOOLCHAINS/elan-installer/elan-init" -y --no-modify-path --default-toolchain none
fi

install_lean_release_fallback() {
  local archive="$LEAN_WASM_DOWNLOADS/$LEAN_ARCHIVE"
  local destination="$ELAN_HOME/toolchains/leanprover--lean4---v4.37.1"
  local staging
  if [[ ! -f "$archive" ]]; then
    download_archive "$LEAN_ARCHIVE_URL" "$LEAN_ARCHIVE_API_URL" "$archive"
  fi
  printf '%s  %s\n' "$LEAN_ARCHIVE_SHA256" "$archive" | sha256sum -c -
  mkdir -p "$ELAN_HOME/toolchains"
  staging=$(mktemp -d "$ELAN_HOME/toolchains/.lean-4.37.1.XXXXXXXX")
  if ! tar --use-compress-program=unzstd -xf "$archive" \
    --strip-components=1 -C "$staging"; then
    rm -rf "$staging"
    return 1
  fi
  if [[ ! -x "$staging/bin/lean" ]]; then
    echo "Lean release fallback does not contain bin/lean" >&2
    rm -rf "$staging"
    return 1
  fi
  local staged_commit
  staged_commit=$("$staging/bin/lean" --version \
    | sed -n 's/.*commit \([^,)]*\).*/\1/p')
  if [[ "$staged_commit" != "$LEAN_COMMIT" ]]; then
    echo "Lean release fallback commit mismatch: expected $LEAN_COMMIT, got $staged_commit" >&2
    rm -rf "$staging"
    return 1
  fi
  if [[ -e "$destination" ]]; then
    echo "Refusing to replace unexpected Lean toolchain path: $destination" >&2
    rm -rf "$staging"
    return 1
  fi
  mv "$staging" "$destination"
}

if ! "$ELAN_HOME/bin/elan" toolchain list | cut -d' ' -f1 | grep -Fxq "$LEAN_TOOLCHAIN"; then
  lean_install_succeeded=0
  for lean_install_attempt in 1 2; do
    echo "Installing $LEAN_TOOLCHAIN (attempt $lean_install_attempt of 2)"
    if timeout --signal=TERM --kill-after=30s 600s \
      "$ELAN_HOME/bin/elan" toolchain install "$LEAN_TOOLCHAIN"; then
      lean_install_succeeded=1
      break
    fi
    echo "Lean toolchain installation attempt $lean_install_attempt failed; clearing the partial installation" >&2
    "$ELAN_HOME/bin/elan" toolchain uninstall "$LEAN_TOOLCHAIN" >/dev/null 2>&1 || true
    if [[ "$lean_install_attempt" -lt 2 ]]; then
      sleep 5
    fi
  done
  if [[ "$lean_install_succeeded" -ne 1 ]]; then
    echo "Elan failed to install $LEAN_TOOLCHAIN after 2 bounded attempts; using the checksummed GitHub release fallback" >&2
    install_lean_release_fallback
  fi
fi
"$ELAN_HOME/bin/elan" default "$LEAN_TOOLCHAIN"

actual_lean_commit=$("$ELAN_HOME/bin/lean" --version | sed -n 's/.*commit \([^,)]*\).*/\1/p')
if [[ "$actual_lean_commit" != "$LEAN_COMMIT" ]]; then
  echo "Lean commit mismatch: expected $LEAN_COMMIT, got $actual_lean_commit" >&2
  exit 1
fi

if [[ "${1:-}" == "--lean-only" ]]; then
  exit 0
fi

bash "$LEAN_WASM_PROJECT_ROOT/scripts/fetch-pinned-source.sh" "$LEAN_SOURCE_DIR" "$LEAN_SOURCE_URL" "$LEAN_COMMIT"
git -C "$LEAN_SOURCE_DIR" checkout --detach "$LEAN_COMMIT"

actual_lean_source_commit=$(git -C "$LEAN_SOURCE_DIR" rev-parse HEAD)
if [[ "$actual_lean_source_commit" != "$LEAN_COMMIT" ]]; then
  echo "Lean source commit mismatch: expected $LEAN_COMMIT, got $actual_lean_source_commit" >&2
  exit 1
fi

# Match Lean's static libuv. Ubuntu's headers can predate Lean's error codes.
libuv_commit=$(awk -F= '/^LEAN_WASM_LIBUV_COMMIT=/{print $2}' "$LEAN_WASM_PROJECT_ROOT/scripts/lean-runtime-config.sh")
bash "$LEAN_WASM_PROJECT_ROOT/scripts/fetch-pinned-source.sh" "$LEAN_WASM_TOOLCHAINS/libuv-src" \
  https://github.com/libuv/libuv.git "$libuv_commit"
git -C "$LEAN_WASM_TOOLCHAINS/libuv-src" checkout --detach "$libuv_commit"

bash "$LEAN_WASM_PROJECT_ROOT/scripts/fetch-pinned-source.sh" "$LEAN_WASM_TOOLCHAINS/emsdk" \
  https://github.com/emscripten-core/emsdk.git "$EMSDK_COMMIT"
git -C "$LEAN_WASM_TOOLCHAINS/emsdk" checkout --detach "$EMSDK_COMMIT"

actual_emsdk_commit=$(git -C "$LEAN_WASM_TOOLCHAINS/emsdk" rev-parse HEAD)
if [[ "$actual_emsdk_commit" != "$EMSDK_COMMIT" ]]; then
  echo "emsdk commit mismatch: expected $EMSDK_COMMIT, got $actual_emsdk_commit" >&2
  exit 1
fi

"$LEAN_WASM_TOOLCHAINS/emsdk/emsdk" install "$EMSDK_VERSION"
"$LEAN_WASM_TOOLCHAINS/emsdk/emsdk" activate "$EMSDK_VERSION"

install_wasm_tools

if [[ ! -f "$LEAN_WASM_DOWNLOADS/$WABT_ARCHIVE" ]]; then
  download_archive "$WABT_URL" "$WABT_API_URL" \
    "$LEAN_WASM_DOWNLOADS/$WABT_ARCHIVE"
fi
printf '%s  %s\n' "$WABT_SHA256" "$LEAN_WASM_DOWNLOADS/$WABT_ARCHIVE" | sha256sum -c -
if [[ ! -x "$LEAN_WASM_TOOLCHAINS/wabt/bin/wasm-objdump" ]] || \
  [[ "$("$LEAN_WASM_TOOLCHAINS/wabt/bin/wasm-objdump" --version)" != "$WABT_VERSION" ]]; then
  mkdir -p "$LEAN_WASM_TOOLCHAINS/wabt"
  tar -xzf "$LEAN_WASM_DOWNLOADS/$WABT_ARCHIVE" \
    --strip-components=1 \
    -C "$LEAN_WASM_TOOLCHAINS/wabt"
fi

# shellcheck source=env.sh
source "$LEAN_WASM_PROJECT_ROOT/scripts/env.sh"

lean --version
lake --version
emcc --version | sed -n '1,2p'
wasm-tools --version
wasm-objdump --version
nix --version || true
