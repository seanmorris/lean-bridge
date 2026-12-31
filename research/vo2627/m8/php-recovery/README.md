# Repeated sessions in PHP FFI

**Local comparison on Linux x86-64.** Both routes used the installed native SDK and runtime, in both library orders. The original adapter remains the one measured in the [matrix](../matrix.html). The alternative changes input conversion in a temporary directory. The same public calls and lifetime checks run against both.

## Where the bytes went

The [session probe](probe.php) sends a 128-leaf tree through a new session, reads a child before and after the fork check, verifies a complete snapshot, closes both handles, checks the owner and live counts and destroys the context. Each measured process did one initial pass and 512 repetitions. Three processes per route, order and PHP version gave 24 pairs. The figures below compare session 512 with session 32, after collection.

| Per process | Original caller | Named array caller |
| --- | ---: | ---: |
| PHP heap delta in each of 24 runs | 66,408 B | 1,128 B |
| Same sampler with no further sessions, per PHP version | 1,128 B | 1,128 B |
| Excess over that control | 65,280 B | 0 B |
| glibc arena used and mapped deltas | 0 B | 0 B |
| Anonymous resident delta | 0 to 69,632 B | 0 B |

The [sampler controls](observer/) make the initial call and record the same five observations without performing the additional sessions. The `sessions` field in those two controls labels the corresponding sampling point. Each retained three more observations between 32 and 512.

The [isolation experiment](control.php) repeats each operation 1,024 times after 32 warmups. Inspecting an element's struct fields on a fresh `FFI::arrayType` array reproduced the growth without calling Lean. Writing an empty list, reading a leaf, opening an empty session and using a fixed array type showed no excess in these controls. The [staged change](stage.py) takes the struct name from the installed header's FFI type, checks the fixture naming convention and allocates a named array with the actual element count. It avoids retaining a cache of array sizes. Encoding one, 16 or 128 leaves through this variant showed no PHP heap growth in the isolated cases. These measurements cannot establish a general PHP defect or rule out retained memory in Lean.

## Recovery and comparison

PHP 8.2.36 with `pcntl_fork` ran 12 child processes per caller. Each child received a stale status for a snapshot, passing the root, opening a new session and destroying the inherited one. Each parent recovered, read the original values and released its owners. The PHP 8.5.10 build had no `pcntl_fork`. Both versions ran the memory study. The two sampler controls are separate from these totals.

The [alternative's full records](validate/) reproduce the installed strict and weak suites on both PHP versions and in both library orders. The only changed field is the expected client hash. Each route recorded 1,829 checks and 351 refusals per typing mode and order. The [original evidence](evidence/), [alternative measurements](named/) and [isolated controls](isolate/) remain separate.

Use `bash run.sh check` here to verify the saved records. Use `ARCHIVES=/path/to/native/packages PHP82=/path/to/php82 PHP85=/path/to/php85 bash run.sh measure` to install the SDK and runtime, stage the variant and repeat the comparisons. The ZIP provides the archives at the default relative path. The check assumes these CLI builds, glibc, Linux procfs and FFI. The fork test requires pcntl on the 8.2 CLI. The study does not qualify multi-request servers, raw callbacks, Zend extension unloading or arbitrary array layouts.
