# Nullable values in installed systems packages

The [producer](https://github.com/seanmorris/lean-bridge/actions/runs/48148123214/job/147767561612)
built the ordinary and reviewed packages twice. Each release matched its
repeat build. All four public applications passed in the initial installation
and in the original relocation test, which supplies a library search path.

The [independent consumer](https://github.com/seanmorris/lean-bridge/actions/runs/48150560129/job/147776236101)
installed the same archives without Lean, removed the application source and
installation feed, and moved the applications. It recorded every result before
failing the final check. Results below apply to both authoring routes.

| Public caller | Moved application | Matrix credit |
| --- | --- | ---: |
| Rust | Passed all 17 checks with the ordinary offline crate and no loader override. | 10 |
| C | Exit 127: the loader could not find the packaged `libhost_null_demo.so`. With a library search path, all 38 checks passed. | 0 |
| C++ | Same missing library. With a library search path, all 19 checks passed. | 0 |
| WIT/WASI | All 51 checks passed without a runtime environment override. The original fixture rewrites the package's linker flags to be executable-relative when compiling this program. | 0 |

The C and C++ packages include the library. Their pkg-config metadata tells
the linker to record its installation directory; moving the directory leaves
the executable pointing to its old location. The result is about finding the
library, not the representation of null.

### What the linker recorded

A [separate diagnostic job](https://github.com/seanmorris/lean-bridge/actions/runs/48152513061/job/147783104797)
compared the shipped metadata without rewriting it. All 16 programs ran at the
original location. Each executable was then moved with its package, without
source, build cache, loader overrides, or the original directory.

| Interface | After moving the program and package |
| --- | --- |
| Unmodified pkg-config: C, C++, WIT/WASI | Exit 127 on both author routes. The executable only searches the old installation path for the package libraries. |
| Shipped CMake target: C, C++ | Exit 127 by default. With the ordinary CMake application option `CMAKE_BUILD_RPATH_USE_ORIGIN=ON`, the same target passes using an executable-relative path. |
| CMake importing the WIT/WASI pkg-config target with that option | Passes. Its search path contains **both** the stale absolute path and a working executable-relative fallback. |

The option is useful to application developers. It does not repair the default
package metadata or add any matrix credit. The [diagnostic receipt](systems-link-audit.json)
records the archive, pkg-config flags, executable, linker search paths, and exit
status for each comparison. Reproduce the receipt with Actions read access:

```sh
node scripts/check-candidate-systems-link-audit.mjs linkage.json
cmp linkage.json docs/evidence/candidate-226b7fe8/systems-link-audit.json
```

### Which package generators need review?

The frozen candidate has **seven** release writers that put the discovered installation directory in the caller's runtime search path. Fixing only the writer that produced Watch leaves six other emitters unchanged. From the verifier checkout, enumerate the actual strings at the candidate, independently of the branch currently checked out:

```sh
git grep -n 'Libs:.*-Wl,-rpath,' 226b7fe8 -- src/release
```

| Family | Files under `src/release/` |
| --- | --- |
| C and C++ | `native-c-family.mjs`, `owned-c-package.mjs`, `c-host-package.mjs`, `c-task-package.mjs` |
| WIT/WASI C callers | `native-wasi.mjs`, `owned-wasi.mjs`, `wit-sync-io-package.mjs` |

The separate `c-family-package.mjs` also writes a `.pc` file but does **not** emit that rpath flag. It is not an eighth instance of the same defect. A CMake imported target can also record an installation path without copying any `.pc` flags, so checking these seven strings cannot certify CMake. Conversely, the already-working shipped WIT launchers should keep their executable-relative search paths.

For a repair, declare the supported installed layout for a downstream executable and its SDK. Link with the published defaults, run once, remove build inputs, move the executable **and** SDK together, confirm the old prefix is absent, and run the unchanged binary again. Test pkg-config and the published CMake interfaces separately on both author routes. Start with HostNull and Watch; their failure modes and positive controls are known. These source locations guide that work; they do not prove seven installed failures or qualify the 988 positions.

The [stored receipt](systems-host-null.json) includes all outcomes, the Cargo
dependency lock, and the inspected archive and runtime hashes. To reproduce
from the verifier checkout using an immutable candidate checkout at
`$candidate`, Actions read access, and space for one route's archive at a time:

```sh
node scripts/replay-candidate-systems-host-null.mjs "$candidate" inspection.json
node scripts/accept-candidate-systems-host-null.mjs inspection.json receipt.json
cmp receipt.json docs/evidence/candidate-226b7fe8/systems-host-null.json
```
