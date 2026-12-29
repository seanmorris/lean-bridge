#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
export LEAN_PATH="$work"
lean -o "$work/Portable.olean" Portable.lean
lean -o "$work/Verify.olean" Verify.lean
lean Check.lean
node --test check.mjs
