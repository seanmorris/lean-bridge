#!/usr/bin/env bash
# Replay the reviewed YAML views package of VO #2679.
#   bash run.sh check    check the review and the recorded evidence. No toolchain is needed.
#   bash run.sh build    build everything again and compare it with the record.
#   bash run.sh record   build everything and write the record. This made evidence/.
# For build and record, set WORK to a directory to create. The other inputs
# default to the local paths of the first build and can be set one by one:
# REPO, SOURCE, LAB, PREPARED, TASK_INPUTS, ORDINARY and NODE_BIN. NODE_BIN is
# the directory of the Node 22.24.0 executable. The runtime identity records
# the Node and zlib versions that packed it, so another Node gives another
# runtime archive.
set -euo pipefail
mode=${1:-check}
if [[ ${2:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$0" "$mode" --limited
fi
python3 -c 'import os; assert len(os.sched_getaffinity(0))<=2 and os.nice(0)>0'
here=$(cd "$(dirname "$0")" && pwd)
cd "$here"
case "$mode" in check|build|record) ;; *) echo 'Use check, build or record' >&2; exit 2;; esac
if [[ $mode != record ]]; then
  sha256sum --quiet -c SHA256SUMS
  node verify.mjs
fi
node review.mjs | cmp - reviewed.binding-ir.json
if [[ $mode == check ]]; then exit 0; fi

work=${WORK:?Set WORK to a directory to create for the build}
repo=${REPO:-/app}
base=2f6be7f11ad12563223e2928868c3fafe79a4c02
source_root=${SOURCE:-/app/build/vo-five.53l5gnoa/cleanup/speed/views/source}
lab=${LAB:-/app/build/lean437-lab.BaFYjwH3}
prepared=${PREPARED:-/app/build/vo-five.53l5gnoa/speed/build/lean-link-spike/lazy}
task_inputs=${TASK_INPUTS:-/app/build/vo-five.53l5gnoa/cleanup/speed/task}
ordinary=${ORDINARY:-/app/build/scoped-views.TZHbJQi4/preview/packages/@lean-bridge-yaml-views-0.1.0.tgz}
node_bin=${NODE_BIN:-$(dirname "$(command -v node)")}
runtime=6be762c4573d467cf3159beda61a8e74cc269a36-cde3b5c909c1da0cfedf80f8b7abe7b5202dada2dd1add0d1be46b3eb2297e7d
[[ $("$node_bin/node" --version) == v22.24.0 ]] || { echo 'Set NODE_BIN to the directory of Node 22.24.0' >&2; exit 2; }
mkdir "$work" "$work/engine" "$work/tmp"
work=$(cd "$work" && pwd)
ulimit -c 0

# The engine is a private copy of the repository at the base commit.
git -C "$repo" archive "$base" -- src schema config scripts patches notices integrations nix poc containers \
  package.json package-lock.json bridge.config.json lean-toolchain LICENSE flake.nix flake.lock | tar -xf - -C "$work/engine"
ln -s "$repo/node_modules" "$work/engine/node_modules"
ln -s "$repo/.toolchains" "$work/engine/.toolchains"
git -C "$repo" show "$base:demos/lean-yaml/views/lean-bridge.exports.json" > "$work/ordinary.exports.json"

export TMPDIR="$work/tmp"
export LEAN_WASM_HOST_LEAN_PREFIX="$lab/lean" LEAN_WASM_EMSDK="$repo/.toolchains/emsdk"
cd "$work/engine"
set +u
source scripts/env.sh
set -u
export LEAN_BRIDGE_JS_EMSDK="$repo/.toolchains/emsdk" EM_CONFIG="$repo/.toolchains/emsdk/.emscripten"
export LEAN_BRIDGE_JS_THREAD_CORE="$lab/repo/build/lean-runtime/$runtime-threaded-task"
export LEAN_BRIDGE_JS_THREAD_INIT="$lab/repo/build/task-init-437-full/libTaskInit.a"
export LEAN_BRIDGE_JS_TARGET_RUNTIME="$lab/repo/build/lean-runtime/$runtime-browser"
export LEAN_BRIDGE_LEAN_PREFIX="$lab/lean" LEAN_BRIDGE_LEAN="$lab/lean/bin/lean" ELAN_TOOLCHAIN=leanprover/lean4:v4.37.1
export LEAN_BRIDGE_RUNTIME_ROOT="$prepared" LEAN_BRIDGE_TEST_TASK_INPUTS="$task_inputs"
export EMCC_CORES=2 BINARYEN_CORES=2 LEAN_NUM_THREADS=2 LEAN_BRIDGE_BUILD_BACKEND=host
export PATH="$node_bin:$lab/lean/bin:$PATH"

# The ordinary route first, as a control on this environment.
node "$here/control.mjs" "$source_root" "$work" "$here/../../../../vo2662/views-input.json"
# The reviewed route, checked against a fresh elaboration by the build itself.
ORDINARY_CONFIGURATION="$work/ordinary.exports.json" ORDINARY="$ordinary" node "$here/build.mjs" "$source_root" "$work" "$here"
# Wrong contracts: the comparison alone, then one real build.
node "$here/negative.mjs" "$work/ordinary-release/packages/npm/@lean-bridge-yaml-views-0.1.0.tgz" "$work/negative.json"
node "$here/refuse.mjs" "$source_root" "$work" "$here"

# Install the reviewed package offline and run the repository's two consumers.
app="$work/app"
mkdir -p "$app/demos/lean-yaml/views" "$app/demos/shared"
for name in installed async-installed api async read-cache worker-node worker-service worker; do
  git -C "$repo" show "$base:demos/lean-yaml/views/$name.mjs" > "$app/demos/lean-yaml/views/$name.mjs"
done
git -C "$repo" show "$base:demos/shared/view-scope.mjs" > "$app/demos/shared/view-scope.mjs"
printf '{"private":true,"type":"module"}' > "$app/package.json"
cd "$app"
npm install --offline --ignore-scripts --no-audit --no-fund --cache "$work/npm-cache" "$work"/handoff/packages/npm/*.tgz > "$work/install.log" 2>&1
first=$(node demos/lean-yaml/views/installed.mjs | tail -1)
second=$(node demos/lean-yaml/views/async-installed.mjs | tail -1)
printf '{\n  "installed": "%s",\n  "worker": "%s"\n}\n' "$first" "$second" > "$work/installed.json"

cd "$here"
cp "$work/handoff/package-set-receipt.json" "$work/package-set-receipt.json"
records=(build.json control.json negative.json refused.json installed.json package-set-receipt.json)
if [[ $mode == record ]]; then
  mkdir -p evidence
  for name in "${records[@]}"; do cp "$work/$name" "evidence/$name"; done
  find . -type f ! -name SHA256SUMS | LC_ALL=C sort | xargs sha256sum > SHA256SUMS
  node verify.mjs
else
  for name in "${records[@]}"; do cmp "evidence/$name" "$work/$name"; done
  sha256sum --quiet -c SHA256SUMS
fi
echo "Reviewed YAML views $mode finished. Built files are in $work/handoff"
