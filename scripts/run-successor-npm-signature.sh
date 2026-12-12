#!/usr/bin/env bash
# Run one independent suite; the hosted workflow shares only the immutable toolchain.
set -euo pipefail
case "${1:-}" in
  host-null|optional-parameter) entry=run-candidate-npm-contract.mjs ;;
  direct-dependent|fin-callbacks|specializations) entry=run-candidate-direct-signature.mjs ;;
  *) exit 2 ;;
esac
suite=$1
selection=${SELECTION:---successor}
case "$selection" in --successor|--repair) ;; *) exit 2 ;; esac
if [[ $# == 2 && $2 == --preflight ]]; then
  exec node "$GITHUB_WORKSPACE/verifier/scripts/$entry" "$selection" "$PWD" --preflight "$suite"
fi
[[ $# == 1 ]]
node_bin=$(dirname "$(command -v node)")
source scripts/env.sh
export PATH="$node_bin:$PATH"
mkdir -p "$GITHUB_WORKSPACE/signatures"
dest="$GITHUB_WORKSPACE/signatures/$suite"
node "$GITHUB_WORKSPACE/verifier/scripts/$entry" "$selection" "$PWD" "$dest" "$suite"
sha256sum "$dest/comparison.json"
