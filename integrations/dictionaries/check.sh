#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
export LEAN_PATH="$work"
lean -o "$work/Portable.olean" Portable.lean
lean -o "$work/Verify.olean" Verify.lean
lean -o "$work/Derive.olean" Derive.lean
lean Check.lean
lean -o "$work/Generated.olean" Generated.lean
node --test check.mjs generated-check.mjs binding-check.mjs
