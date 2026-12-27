# Upstream patches

The runtime builds apply these patches to Lean 4.37.1 in the order set by [the runtime configuration](../scripts/lean-runtime-config.sh). [Nix](../nix/wasm-toolchain.nix) pins the Lean and libuv sources. Browser and threaded profiles now share the patch set, but use different compiler flags.

## Patch inventory

| Patch | Purpose |
|---|---|
| [Conditional pthreads](lean4-4.37.1-emscripten-conditional-pthreads.patch) | Enable pthreads only when the runtime profile requests them. |
| [Offline libuv source](lean4-4.37.1-offline-libuv-source.patch) | Accept the pinned libuv source without a network fetch. Use libuv's unsupported-operation path for thread naming on Emscripten. |
| [Exclusive rename](lean4-4.37.1-wasm-rename-if-new.patch) | Report an unsupported operation on Emscripten instead of simulating an atomic no-overwrite rename with a racy check followed by a rename. |

The 4.32.2 patches remain for historical builds. Lean 4.37.1 already declares the temporary-file and temporary-directory entry points without a world argument and no longer uses the old C++ string-to-list implementation. The CLI ships only the current patch set.

## Why patches live here

Toolchain patches are build inputs. Keeping them as standalone unified diffs makes the changed upstream lines reviewable, hashable, and reproducible. Runtime shims, generated adapters, and repository implementation changes belong elsewhere; this directory is only for changes applied to external source trees.

A patch should correspond to a reproduced upstream extension-point failure. It should be the smallest change that permits the required target or input model. Broad refactors and speculative cleanup make upstream upgrades harder to audit.

## Patch lifecycle

When adding or revising a patch:

1. Record the failing upstream command and source revision.
2. Confirm that repository configuration or an existing upstream option cannot express the requirement.
3. Create a focused diff against the pinned source.
4. Add it in explicit order to the affected profile; update the Nix derivation when the profile enters the release graph.
5. Rebuild the affected runtime, component, and clean-consumer paths.
6. Record patch identity and test evidence in the toolchain inventory.

When updating Lean, test whether upstream incorporated the change. Remove obsolete patches instead of carrying no-op or partially applied diffs forward. If the change remains necessary, regenerate it against the new source and review the complete diff.

## Verification and policy

Patch application is exercised by the pinned Nix runtime and component builds. The [patch policy](../docs/architecture/patches.md) defines when an upstream modification is acceptable. The [toolchain inventory](../docs/evidence/toolchain-inventory.md) records source revisions and patch hashes, while component and runtime evidence records the executed outputs.
