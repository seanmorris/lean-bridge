# Deferred dlsym indexing

The default dynamic main links in `scripts/build-lean-link-spike.sh` and
the JavaScript task SDK use [the same staging helper](../../src/build/emscripten-lookup.mjs).
It checks the complete Emscripten 6.0.6 `src/lib/libdylink.js` SHA-256 before
applying four unique edits in a private compiler tree. A changed source,
missing edit or missing marker in the linked loader fails the build. The
shared SDK stays untouched. The final static link, side modules and the
separate PHP-Wasm compiler retain their usual compilation paths.

The main build records the upstream and staged source digests in
`audit/emscripten-lookup.json`. The task SDK includes both in the
`sources.recipe` digest. Regenerate packages and runtime receipts together
when updating the compiler or transformation. Review the upstream lookup
and pthread catchup logic before changing the expected digest.

## Differential probe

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

## Paired benchmark

After a browser-profile build, run
`bash integrations/emscripten/relink.sh /path/to/consumer /path/to/new-results`.
The consumer must have the runtime and both YAML packages installed.
Use `LEAN_BRIDGE_RUNTIME_ROOT` to select a prepared lazy main directory
and `LEAN_BRIDGE_JS_TARGET_RUNTIME` to select its matching runtime sources.

The script relinks both loaders from identical objects and rejects any
difference in Wasm. It also requires the default loader to match the
prepared and installed JavaScript bytes. Only a disposable stock fixture
receives a replacement loader. The installed packages stay untouched.

Both fixtures run the installed correctness checks before timing. The order
is stock, default, default, stock. The files labeled `rebuilt` use the
installed default. Results include hashes, initialization, per-operation
samples, heap changes and first, distinct and repeated lookups. Compare
like workloads across fresh processes. Only the unmodified install provides
package qualification evidence.
