# Lean and Emscripten Patch Policy

## Current decision

The [runtime build](../../scripts/lean-runtime-config.sh) applies three patches to a disposable copy of Lean 4.37.1. Their order and contents are part of the runtime’s build identity.

- [Conditional pthreads](../../patches/lean4-4.37.1-emscripten-conditional-pthreads.patch) enables `-pthread` only when the profile requests it. This lets a single-threaded browser load the runtime without shared memory.
- [Offline libuv](../../patches/lean4-4.37.1-offline-libuv-source.patch) lets CMake copy the pinned libuv source from `LEAN_WASM_LIBUV_SOURCE` instead of fetching it. On Emscripten, libuv reports that getting and setting thread names are unsupported.
- [Exclusive rename](../../patches/lean4-4.37.1-wasm-rename-if-new.patch) returns `ENOSYS` when Emscripten cannot provide an atomic rename that preserves an existing destination. Checking for a file before renaming it would allow another writer to create the file between the two operations.

Lean 4.37.1 no longer needs the earlier signature patches. The [threaded task probe](../evidence/threaded-task-probe.md) records the original temporary-file ABI problem. The [patch inventory](../../patches/README.md) distinguishes those historical inputs from the current build.

The rest of the design uses existing extension points:

- Lean-generated C and the public runtime/FFI surface;
- explicit C/C++ adapter code and generated module initializers;
- Lake/custom facets for Wasm link inputs and generated artifacts;
- Emscripten main/side modules, exported symbols, preload/locator hooks, and JS libraries or `EM_JS` where appropriate;
- generated ESM descriptors and application-level registries.

The cross-compiled `Init` build requires target flags to be supplied through `LEANC_INTERNAL_FLAGS` when configuring Lean's stage CMake directly. This is configuration, not a source patch. The build invokes the generated `stdlib.make` so `LEAN_CC=emcc` is authoritative, and it audits one linked archive member as wasm32. Direct Lake invocation is forbidden because it can silently emit host objects.

## Character lists on Wasm32

In Lean [4.32.2](https://github.com/leanprover/lean4/blob/f3b06c705e6c85f5314019d5d3baab0fec5b580c/src/runtime/object.cpp#L2146), `string_to_list_core` ends a list with `lean_box_uint32(0)`. That happens to represent `List.nil` on a 64-bit host. On Wasm32 it allocates a number instead. Reading another list element can then return an extra NUL character or trap.

After building the browser runtime, run:

```sh
node --test --test-name-pattern="sealed npm" tests/component-npm-package.test.mjs
```

Without the fix, `String.ofList (s.toList.drop 2)` returned `"int\0"` for `"!!int"` and could trap on an empty input. Trimming the result in JavaScript would lose real NUL characters and would not fix comparisons inside Lean. The patch uses `lean_box(0)` for the empty list. It changes neither the native toolchain nor the calling convention. Rebuild the shared Wasm runtime and its packages together.

Upstream [replaced this conversion](https://github.com/leanprover/lean4/pull/15533). Lean 4.37.1 uses the replacement, so we dropped the patch and kept the installed-package test. The same test exercises `Float.pow`, which needs a separate `pow` export from the shared runtime, not a Lean source patch.

## Patch admission test

A proposed upstream or fork patch is admitted only after a minimal reproducible experiment proves that existing hooks cannot meet a required invariant. The patch record must include:

1. exact pinned upstream revision and failing command;
2. smallest source-level blocker and why an adapter cannot solve it;
3. effects on all eight permanent lenses;
4. smallest isolated patch surface and feature gate;
5. ABI, compatibility, maintenance, and security cost;
6. tests covering success, failure, and no-patch behavior;
7. upstream contribution path and fallback if rejected; and
8. migration/removal conditions.

Local Emscripten patches in existing user repositories are relevant evidence, especially for bundler asset discovery, but must not be silently copied into this project or made mandatory without this test. Accepted upstream equivalents should be preferred when they satisfy the same requirement.
