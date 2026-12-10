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

### What happens after `cmake --install`?

The hosted linker test moved executables from the build directory. A separate
[local install test](systems-cmake-install.json) took both original hosted ZIPs
and used CMake 3.25.1 to install the caller into the SDK prefix. It deleted the
source and build tree, ran the installed program, moved the entire prefix, and
ran the **same installed binary** again. No step supplied a runtime search path.

| CMake discovery interface | Build tree | Installed at original prefix | After moving prefix |
| --- | --- | --- | --- |
| Shipped CMake config (C and C++, both routes) | Pass | Exit 127 | Exit 127 |
| Imported pkg-config target (C, C++, WIT/WASI, both routes) | Pass | Pass | Exit 127 |

For the config target, installation removed CMake's build-tree search path;
the installed executable had no ELF runtime search path. For the pkg-config
target, the installed binary retained a path to the original prefix. The
loader selected the expected packaged libraries while that prefix existed.
After the move it could not find the adapter. Finding a target at configure
time and running from the build tree therefore test neither installed case.
The frozen generators that write these package files are
[native-c-family.mjs](https://github.com/seanmorris/lean-bridge/blob/226b7fe8db2bfef130b0587bcfabd9b218e1f759/src/release/native-c-family.mjs#L139-L172)
and [native-wasi.mjs](https://github.com/seanmorris/lean-bridge/blob/226b7fe8db2bfef130b0587bcfabd9b218e1f759/src/release/native-wasi.mjs#L76-L85).

To reproduce on x86-64 Linux with glibc, CMake, pkg-config, GCC/G++, binutils,
tar and unzip, put GitHub Actions artifacts `16210521459` and `16209971963`
in a directory as `ordinary.zip` and `reviewed.zip`. Use an **absent** output
path. Exit 2 means the test completed and found deployment failures; exit 1
means it could not verify the inputs or complete the probe.

```sh
node scripts/check-candidate-systems-cmake-install.mjs --original "$ZIP_DIR" install.json
# With the recorded toolchain, this comparison passes even though the probe exits 2.
cmp install.json docs/evidence/candidate-226b7fe8/systems-cmake-install.json
```

For a rebuilt `host-null-demo@1.0.0` test handoff, supply its independently
authenticated package-set receipt digest. Run once per authoring route. Exit 0 requires all
five public interfaces to pass before installation, after installation, and
after relocation, with the loaded libraries matching the package bytes.
That clears this control only; the full matrix still needs its own evidence.

```sh
node scripts/check-candidate-systems-cmake-install.mjs --handoff "$HANDOFF" "$RECEIPT_SHA256" tested.json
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
