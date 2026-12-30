# Installed consumer profiles

**M8 · VO #2649 · 30 December 2026 · In progress**

[Explore the matrix](matrix.html) or [download the CSV](matrix.csv). The 17 [profiles](../../vo2662/evidence/profiles.json) each have an ordinary and a reviewed route. Each of those 34 combinations has three independent entries for copies, dictionaries and live Views.

| Evidence | Entries | What the entry establishes |
| --- | ---: | --- |
| Native | 22 | The first Linux x86-64 installation checks passed in C11, C++20 and Rust, or for copies and dictionaries in PHP FFI. |
| Limited | 2 | PHP FFI can leave a View pinned if a callback exits, exhausts memory or lets an exception escape. |
| Earlier | 18 | Node.js and strict TypeScript have M4–M6 evidence. The browser, React and worker View tests cover the Ticket and YAML examples. |
| Open | 60 | This fixture still needs an installed caller and direct evidence for the route and capability. |

Select an entry for the results file, release record, package digests and replay command. The CSV includes the SHA-256 of both records. Native entries identify the SDK archive followed by the shared runtime archive. Counts for a combined suite apply once per run. The matrix tracks experiments. Full M8 review still requires the [acceptance checks](../implementation-plan.md#m8), including the outstanding lifecycle and performance work.

## What the first installations showed

The [C, C++ and Rust guide](native/README.md) covers both library orders, compiler refusals, failure recovery and the single shared Lean runtime. Across 54 processes, borrowing one child was fastest in 52 single-leaf tests. Copying was fastest in 45 full scans. A single snapshot won the other nine. [Raw observations and medians](native/times.md) describe this machine and fixture.

The [PHP CLI guide](php/README.md) covers strict and weak callers, layout, shutdown and stack controls. Each route and typing mode recorded 1,829 checks, including 351 expected refusals. PHP 8.5.10 and 8.2.35 agreed. A separate replay on 8.5.10 and 8.2.36 reproduced the same behavior. Guarded exceptions released their Views. A jump out of the callback can bypass native cleanup. The PHP-only deep-array control can also crash a disposable process with a small Fiber stack.

Zend needs independent diagnostics. PHP-Wasm needs a 32-bit producer for the same fixture, followed by startup and lazy-loading tests. WIT/WASI needs independent arena, resource and post-return checks. The remaining host packages stay open under #2641.

## Replay from this directory

Use the combined ZIP on Linux x86-64. The [native guide](native/README.md#replay) lists the pinned tools. The first three commands verify saved results without installing the packages. The last two extract and test private installations offline.

```bash
python3 matrix.py
bash native/run.sh check
bash php/run.sh check
bash native/run.sh install
PHP=/app/.toolchains/php-8.5.10-ffi/bin/php PHP_OTHER=/usr/bin/php bash php-install.sh
```

Set `PHP` to the primary 64-bit CLI with FFI and `PHP_OTHER` to an optional second CLI. The [PHP installer](php-install.sh) checks both release records and the archives, verifies the 14 files used by PHP and runs the shutdown probes in child processes with core dumps disabled. The original build used a symlink to the runtime. The archive installs a private copy with identical bytes.

For fresh timing samples use `bash native/run.sh measure`. For two new builds per route use `bash native/run.sh build` in a full checkout with the pinned toolchains. To update the matrix after reviewing new results run `python3 matrix.py --record`, inspect both generated files and rerun `python3 matrix.py`.
