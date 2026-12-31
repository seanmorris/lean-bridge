#!/usr/bin/env bash
# Source in a subshell at the root of the bridge checkout.
set -eo pipefail
lab=${LAB:-/app/build/lean437-lab.BaFYjwH3}
repo=${HOST_REPO:-/app}
prepared=${PREPARED:-/app/build/vo-five.53l5gnoa/speed/build/lean-link-spike/lazy}
task_inputs=${TASK_INPUTS:-/app/build/vo-five.53l5gnoa/cleanup/speed/task}
node_bin=$(dirname "$(command -v node)")
runtime=6be762c4573d467cf3159beda61a8e74cc269a36-cde3b5c909c1da0cfedf80f8b7abe7b5202dada2dd1add0d1be46b3eb2297e7d
export LEAN_WASM_HOST_LEAN_PREFIX="$lab/lean" LEAN_WASM_EMSDK="$repo/.toolchains/emsdk"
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
ulimit -c 0
