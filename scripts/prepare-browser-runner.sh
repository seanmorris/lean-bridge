#!/usr/bin/env bash
# The locked engine, Wasm runtime and three browsers coexist on one runner.
set -euo pipefail
df -h /
if [[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted ]]; then
  # Only the disposable hosted image has these unrelated SDKs to reclaim.
  sudo rm -rf -- /usr/share/dotnet /usr/local/lib/android /opt/ghc /usr/local/.ghcup /opt/hostedtoolcache/CodeQL
  df -h /
fi
