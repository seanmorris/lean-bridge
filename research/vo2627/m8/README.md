# Installed consumer profiles

**M8 · VO #2649 · 30 December 2026 · In progress**

[Explore the matrix](matrix.html) or [download the CSV](matrix.csv). The 17 [profiles](../../vo2662/evidence/profiles.json) each have an ordinary and a reviewed route. Each of those 34 combinations has three independent entries for copies, dictionaries and live Views.

| Evidence | Entries | What the entry establishes |
| --- | ---: | --- |
| Native | 60 | Linux x86-64 installations passed all three suites in C11, C++20, Rust, CPython, Ruby, Perl, .NET, Java, Kotlin and PHP FFI. |
| Node | 12 | Node.js and the independently compiled TypeScript caller ran the combined installation in both import orders. |
| Browser | 18 | Browser JavaScript, React and a dedicated worker each ran all three suites in Chromium, Firefox and WebKit. |
| Wasmtime | 6 | Both WIT/WASI routes passed with an installed component and native Lean imports. |
| PHP-Wasm | 6 | PHP 8.4.1 ran the wasm32 package at startup and through `dl()`, with strict and weak callers. |

All 102 entries now have installed evidence. The matrix covers these fixtures and environments. The [qualification review](review.md) records what remains outside the measurements.

Select an entry for the results file, release record, package digests and replay command. The CSV includes the SHA-256 of both records. Browser entries list the npm archive and Wasm module. Python lists the route wheel, runtime wheel and typing dependency. Perl lists the CPAN source archive first. Ruby lists the gems built with 3.3.12 and 3.1.2 first. .NET lists the NuGet archive and assembly. Java and Kotlin list the JAR, POM and standard library. The SDK and shared runtime digests follow those archives and appear alone for C, C++, Rust and PHP FFI. PHP-Wasm lists its SDK and runtime. Node and TypeScript list the copy and live npm archives followed by the runtime. Wasmtime lists the WIT package, engine, SDK and runtime in that order. Counts for a combined suite apply once per run. The matrix tracks experiments. Full M8 review still requires the [acceptance checks](../implementation-plan.md#m8), including the outstanding lifecycle and performance work.

The [release table](release.csv) links 34 decisions to the original records and measurement files. The [PHP isolation study](php-recovery/README.md) and [extended Ruby and Perl study](script-costs/README.md) add memory and recovery evidence. The [L4YAML integration rehearsal](yaml-next/README.md) independently tests a possible dependency update. The upgrade is on hold because raw output lost line feeds in 32 cases. A [separate package comparison](yaml-next/installed/README.md) tests a proposed writer fix and the bridge’s handling of document separators.

## What the installations showed

The [Node.js and TypeScript installation](node/README.md) checked the legacy API before and after relocation and ran independent callers in the moved installation. The three suites exercised the original copies, the dictionary operations and live Views. The TypeScript compiler refused 35 invalid uses. The [Node and PHP study](access.md) reports 20 measured sessions. The [managed comparison](managed-costs/times.md) reports 12 more. The [memory study](footprint/README.md) records separate samples for native, Python, Wasmtime and browser clients.

The [React chart](interaction/report.html) shows elapsed time and the share spent reading for one, 16 and 128 items. The [initial Ruby and Perl measurements](script-baseline/README.md) include interpreter-only memory controls and six failure cases.

The [browser package](browser/README.md) ran in three engines on both routes. The page, React component and dedicated worker each exercised 26 copied operations, 5 dictionary operations and 7 View sites. Across all six [page measurements](browser/report.html), a borrowed child had the lowest median for one leaf and a single root snapshot had the lowest median for a full scan. All 18 runs closed with no live handles, owners or outstanding copy allocations. In every worker comparison, a single request for the 128 reads took less time at the median than 128 serial requests. One snapshot was faster still. Each engine also rejected a changed Wasm file. Browser reflection can invoke Proxy traps.

The [C, C++ and Rust guide](native/README.md) covers both library orders, compiler refusals, failure recovery and the single shared Lean runtime. Across 54 processes, borrowing one child was fastest in 52 single-leaf tests. Copying was fastest in 45 full scans. A single snapshot won the other nine. [Raw observations and medians](native/times.md) describe this machine and fixture.

The [WIT/WASI guide](wit/README.md) covers typed node tables, resource lifetimes, post-return and disposable stores. Both routes passed in both library orders. The [first 18 timing runs](wit/times.md) favored an existing root for one leaf and a single snapshot for all 128 leaves. In a [second run](wit/replay-times.md), copying won 2 of the 18 full scans.

The [CPython guide](python/README.md) covers installed wheels, interpreter isolation and release during garbage collection. Both library orders passed 895 checks on each route with CPython 3.11.16 and 3.12.14 on glibc 2.39. In [36 timing processes](python/times.md), a child on an existing root won every single-leaf read and a single snapshot won every full scan.

The [Ruby gem](ruby/README.md) passed 2,323 checks per route and load order on Ruby 3.3.12 and 3.1.2. Its Fiddle client uses the Linux x86-64 convention for passing View tokens. Use one route per process and leave the libraries loaded through shutdown.

The [Perl distribution](perl/README.md) passed 493 checks per route and load order on Perl 5.36.3 and 5.38.2 with and without threads. Each installation compiled the XS adapter for the chosen interpreter. A callback that exited with code 9 left the View session free to close.

The [.NET caller](dotnet/README.md) restored a local NuGet package and passed 2,247 checks per route and library order on .NET 8.0.30. A thread pool continuation after an await could lose access. The successful caller kept operations and disposal on one dedicated thread.

The [Java and Kotlin callers](jvm/README.md) used independent Maven repositories and separate public types. Before warmup, Java passed 116 checks and Kotlin passed 124 per route and library order. Each refused the other route's SDK. All three managed callers recovered from exceptions raised inside visits.

The [PHP FFI client](php/README.md) retains a temporary owner, then calls user code in PHP. It passed 1,829 checks per mode, route and library order on PHP 8.5.10 and 8.2.36. Shutdown released the temporary owner after an uncaught exception, `exit` and a memory limit. Direct callbacks through `vo_visit` still left a native pin in the three negative controls.

The [Zend comparison](php-replay/README.md) covered 6 operations and 2 View sites on PHP 8.5.10. Unloading the extension at shutdown ended 81 of 400 processes with a signal in the archive replay. Keeping it loaded with `-z nodelete` let all 400 finish normally. The FFI entries in the matrix retain their original scope.

The [PHP-Wasm installation](php-wasm/README.md) uses the eight real [Std initializers](wasm-std/README.md). In [headless Chromium](php-wasm-browser/README.md), both routes matched the Node.js suite results. The independent replay recorded a different outcome after unbounded recursion. One refresh failed and another was skipped after the harness marked the instance lost. Each route passed 2,402 checks with startup and lazy loading, including 369 expected refusals. Use a secure context for the browser client. A number above 2,147,483,647 travels as decimal text. Load extensions before a visit. A fatal error may require replacing the instance.

## Replay from this directory

Use the combined ZIP on Linux x86-64. The [native guide](native/README.md#replay) lists the pinned tools. Use the check commands for saved observations. The install and replay commands exercise local packages offline.

```bash
python3 matrix.py
bash native/run.sh check
bash php/run.sh check
python3 php-replay/check.py
bash wit/run.sh check
bash python/run.sh check
bash ruby/run.sh check
bash perl/run.sh check
bash dotnet/run.sh check
bash jvm/run.sh check
python3 wasm-std/build.py check
bash browser/run.sh check
bash node/run.sh check
bash php-wasm/run.sh check
bash php-wasm-browser/run.sh check
python3 access.py
python3 managed-costs/run.py
python3 footprint/check.py
python3 interaction/check.py
bash script-baseline/run.sh check
bash script-costs/run.sh check
bash php-recovery/run.sh check
bash yaml-next/run.sh check
bash yaml-next/installed/run.sh check
python3 release.py
bash yaml-next/run.sh install
bash native/run.sh install
bash wit/run.sh install
bash python/run.sh install
RUBY=/app/.toolchains/ruby33/bin/ruby RUBY_OTHER=/usr/bin/ruby bash ruby/run.sh replay
bash perl/run.sh install
bash dotnet/run.sh install
bash jvm/run.sh install
bash browser/run.sh install
bash node/run.sh install
bash php-wasm/run.sh replay
bash php-wasm-browser/run.sh replay
PHP=/app/.toolchains/php-8.5.10-ffi/bin/php PHP_OTHER=/usr/bin/php bash php-install.sh
```

The [browser replay](browser/README.md#replay) needs Node, TypeScript, Vite, React and Playwright with its three engines. Set `DOTNET` to the .NET 8 SDK executable. The [JVM instructions](jvm/README.md#replay) list the JDK, Maven, Kotlin and `JVM_GLIBC` paths. For the glibc 2.39 runs set `PERL_GLIBC`, `RUBY_GLIBC` and `PYTHON_GLIBC` to the directory matching [these digests](python/glibc239.json). The ZIP omits the interpreters and glibc.

Set `PHP_WASM` to the installed php-wasm 0.1.0 package directory. Set `PHP` to the primary 64-bit CLI with FFI and `PHP_OTHER` to an optional second CLI. The [PHP installer](php-install.sh) checks both release records and the archives, verifies the 14 files used by PHP and runs the shutdown probes in child processes with core dumps disabled. The original build used a symlink to the runtime. The archive installs a private copy with identical bytes.

Run `bash php-costs.sh` with the two pinned PHP CLIs and `PHP_WASM` to repeat the 12 PHP timings and eight documentation examples. For fresh native timing samples use `bash native/run.sh measure`. For two new builds per route use `bash native/run.sh build` in a full checkout with the pinned toolchains. To update the matrix after reviewing new results run `python3 matrix.py --record`, inspect both generated files and rerun `python3 matrix.py`.
