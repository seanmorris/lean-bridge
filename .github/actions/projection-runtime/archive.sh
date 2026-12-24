#!/usr/bin/env bash
# Only the Nix runtime crosses runners. Never transfer the executable engine
# (it references the producer's Nix store), package results, or a test verdict.
set -euo pipefail

archive="${RUNNER_TEMP:?}/projection-runtime/runtime.tar.gz"
runtime=build/consumer-ci-runtime

check_runtime() {
  test -s "$runtime/lazy/main.mjs"
  test -s "$runtime/lazy/main.wasm"
  test -s "$runtime/audit/artifact-manifest.json"
}

case "$1" in
  pack)
    check_runtime
    mkdir -p "$(dirname "$archive")"
    tar -czf "$archive" -C "$runtime" lazy audit/artifact-manifest.json
    digest=$(sha256sum "$archive")
    echo "sha256=${digest%% *}" >> "$GITHUB_OUTPUT"
    ;;
  restore)
    [[ ${RUNTIME_SHA256:-} =~ ^[0-9a-f]{64}$ ]]
    printf '%s  %s\n' "$RUNTIME_SHA256" "$archive" | sha256sum --check
    mkdir -p build
    mkdir "$runtime"
    tar --keep-old-files --no-same-owner -xzf "$archive" -C "$runtime"
    check_runtime
    ;;
  *) exit 64 ;;
esac
