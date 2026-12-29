# Deferred dlsym indexing

Run `bash integrations/emscripten/probe.sh` from the repository root after the
Emscripten 6.0.6 bootstrap. Set `LEAN_WASM_EMSDK` for a non-default SDK.
The probe stages a private compiler tree, checks the exact upstream loader
digest, compiles real Wasm libraries, and compares the stock and changed
main modules in Node. The compiler tree is removed on exit.

The loader must recognize only enumerable own exports and reject stubs.
Already registered functions and data addresses need no enumeration.
A new function needs its original enumeration index for thread catchup.
Compute that index before registering it and preserve both the non-BigInt
alias and Asyncify wrapper behavior. No cached export list survives a load,
unload or mutation.

The differential test covers hidden, missing, inherited and stub exports,
export replacement, registration order and both compile-time switches.
The installed compiler probe loads two modules with the same exported
names into a shared heap and repeats the calls from a pthread. It compares
relocated global references separately because Emscripten can bind both
modules to the first global of that name.

This is an opt-in compiler experiment. The locked runtime, release digests
and the PHP-Wasm toolchain have no dependency on this directory.

## Paired benchmark

After a browser-profile build, run
`bash integrations/emscripten/relink.sh /path/to/consumer /path/to/new-results`.
The consumer must have the runtime and both YAML packages installed.
Use `LEAN_BRIDGE_RUNTIME_ROOT` to select a prepared lazy main directory
and `LEAN_BRIDGE_JS_TARGET_RUNTIME` to select its matching runtime sources.

The script relinks from the original objects and refuses a different Wasm
binary. It checks both loaders in disposable copies of the install, then
runs the same prewarmed workloads in stock, rebuilt, rebuilt, stock order.
Results include hashes, initialization, raw samples and heap changes. Only
the JavaScript loader changes in the experimental copy. The copy is a
benchmark fixture and has no release provenance.
