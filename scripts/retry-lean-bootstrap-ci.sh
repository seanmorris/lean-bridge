#!/usr/bin/env bash

# Retry one command only for Lean's observed transient MinMaxIdx bootstrap failure.

set -euo pipefail

if [[ "$#" -eq 0 ]]; then
	echo "usage: retry-lean-bootstrap-ci.sh COMMAND [ARG ...]" >&2
	exit 2
fi

LEAN_BRIDGE_RETRY_LOG=$(mktemp "${TMPDIR:-/tmp}/lean-bridge-bootstrap-retry.XXXXXX")
# Match a single Lean diagnostic, even with a Nix log prefix. A successful
# MinMaxIdx build followed by a simp failure elsewhere must not trigger this.
# shellcheck disable=SC2016 # Backticks are part of Lean's literal diagnostic.
diagnostic='error: ([^ ]*/)?Init/Data/List/MinMaxIdx\.lean:(297:12|308:8): `simp` made no progress$'
trap 'rm -f -- "$LEAN_BRIDGE_RETRY_LOG"' EXIT

for attempt in 1 2; do
	set +e
	"$@" 2>&1 | tee "$LEAN_BRIDGE_RETRY_LOG"
	statuses=("${PIPESTATUS[@]}")
	set -e
	if (( statuses[1] != 0 )); then exit "${statuses[1]}"; fi
	if (( statuses[0] != 0 && attempt == 1 )) \
		&& grep -Eq "$diagnostic" "$LEAN_BRIDGE_RETRY_LOG"; then
		echo "Detected the known transient Lean Init bootstrap failure. Retrying the exact command once." >&2
		continue
	fi
	exit "${statuses[0]}"
done
