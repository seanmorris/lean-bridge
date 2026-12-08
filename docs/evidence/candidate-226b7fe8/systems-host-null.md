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
library, not the representation of null. It does not establish whether a
different documented build or deployment route succeeds.

The [stored receipt](systems-host-null.json) includes all outcomes, the Cargo
dependency lock, and the inspected archive and runtime hashes. To reproduce
from the verifier checkout using an immutable candidate checkout at
`$candidate`, Actions read access, and space for one route's archive at a time:

```sh
node scripts/replay-candidate-systems-host-null.mjs "$candidate" inspection.json
node scripts/accept-candidate-systems-host-null.mjs inspection.json receipt.json
cmp receipt.json docs/evidence/candidate-226b7fe8/systems-host-null.json
```
