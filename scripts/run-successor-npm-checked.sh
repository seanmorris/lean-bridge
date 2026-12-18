#!/usr/bin/env bash
# The product's original CI sets its own browser selection. Use the same three engines for
# the independent by-name clients after both original, relocated builds finish.
set -euo pipefail
[[ $# == 1 ]]
case "$1" in callback-checked-record|callback-subtype) ;; *) exit 2 ;; esac
node_bin=$(dirname "$(command -v node)")
source scripts/env.sh
export PATH="$node_bin:$PATH"
dest="$GITHUB_WORKSPACE/npm-checked/$1"
verifier="$GITHUB_WORKSPACE/verifier/scripts"
mode=${FIELD_MODE:---successor}
env -u LEAN_BRIDGE_TYPE_CORPUS_BROWSERS node "$verifier/run-candidate-npm-checked.mjs" "$mode" "$PWD" "$dest" "$1"
node "$verifier/run-successor-npm-checked-clients.mjs" "$PWD" "$1" "$dest" "$mode"
