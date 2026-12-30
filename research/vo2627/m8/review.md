# Qualification review for the 17 installed profiles

**30 December 2026 · VO #2649, #2650 and #2651 · M8 in progress**

All [102 entries](matrix.html) have installed evidence. For each of 17 clients, both ordinary and reviewed packages passed the separate copy, dictionary and live View suites. This is a result for the selected recursive fixture. The [plan](../implementation-plan.md#m8) requires more evidence before any wider support or performance claim.

For each client, select the capability in the matrix to find the exact caller record, release record, package digests and replay command. The [CSV](matrix.csv) also gives the SHA-256 of the records. Follow the client links below for the compiler, loader, runtime closure, tested environment and fault cases. The common inputs are the [type graph](../m2/README.md), [public names](../m3/README.md), [copies](../m4/README.md), [dictionaries](../m5/README.md) and [live operations](../m6/live/README.md). The installation evidence is scoped to these archives. A new revision or a different interpreter needs a new run.

## Release decision

**Keep all 34 profile and route combinations in research.** The [release table](release.csv) connects each installation to its own records, timing samples, measured memory, recovery scope and remaining application decision. Run `python3 release.py` to compare the table with the checked matrix and recompute the evidence hashes. A hold reflects missing qualification evidence. All 102 installation checks still pass. Existing public APIs, packages and CI budgets stay unchanged.

For YAML, **retain 0.7.0 and both writer backports**. The [integration rehearsal](yaml-next/README.md) corrected 24 reads on 132 block scalars. The raw writer changed 32 values, including the [one-blank-line example](yaml-next/upstream.md). Both normalization guards refused these writes. Require a successful read-back before changing the pin. A separate [native writer trial](yaml-next/followup/README.md) reduced changed values from 495 to zero on 1,566 cases. Its 306 focused tests passed. The [local package comparison](yaml-next/installed/README.md) reproduced the fix in the indexed npm and Python packages. Both installed View routes also passed 48 streams after the bridge stopped adding an extra line feed. The [submission checklist](yaml-next/installed/review/README.md) records a failed vocabulary check after the focused build. Discuss the writer issue and complete the full upstream checks before submitting. The 27 [YAML browser sessions](yaml-next/times.md) exercise a separate application and are outside the recursive fixture matrix.

## Reading a tree

For a single leaf on a live root, measure borrowing one child, taking a detached snapshot of it and closing the child. For a full traversal, measure taking a single snapshot and reading locally. Include a separate comparison that passes the original input through the copy API. Creating a root and opening a session have costs of their own. Check the answers before comparing timings. The zero-based browser, Node, PHP and managed clients expect 127 and 8,128. The one-based Python, Ruby and Perl callers expect 64 and 8,256.

- In all 20 [Node and PHP sessions](access.md), all 12 [managed sessions](managed-costs/times.md) and all 18 [browser sessions](footprint/samples.md), borrowing had the lowest median for one leaf. A single snapshot had the lowest median for all 128 leaves.
- The [native measurements](native/times.md) differ. In 54 processes the cost of a full copy was lowest in 45 full scans. The single snapshot won the other nine. For one leaf the borrow won 52 times.
- The [worker study](browser/report.html) separates request overhead from local reads. Across all six engine and route pairs, sending one request for all 128 leaves beat sending 128 requests in sequence. One snapshot was faster still. These timings exclude rendering a complete application.
- The [Python](python/times.md), [Ruby and Perl](script-costs/times.md) and [Wasmtime](wit/times.md) studies report their own process distributions. The [second Wasmtime run](wit/replay-times.md) includes two full scans where copying won.

Use the raw timings within each client. Starting a process per copy in Node, crossing a JS worker boundary, reading a WIT resource and calling a shared library have different fixed costs. These experiments ran on a shared Linux x86-64 host and exclude GPU measurements.

## What a React user sees

The [interactive chart](interaction/report.html) compares 16,200 verified list updates in three fresh sessions per browser and route. The [raw timings](interaction/README.md) measure the interval from starting a read through React committing the DOM change. Borrowing had the lowest median for one item in all six comparisons. Taking a snapshot won all six at 16 items and again at 128. For 128 items the snapshot medians ranged from 0.537 to 1.219 ms, with 69% to 84% of the interval spent reading. The measurement excludes layout and paint.

The [initial Ruby and Perl study](script-baseline/README.md) checked 108 timing and 36 lifecycle processes. It measured a 1,000-round interval after warmup. Wide-tree memory remained above the original baseline even after live counts reached zero. The interpreter-only controls retained memory too.

The [longer Ruby and Perl study](script-costs/README.md) kept the first series separate. Its 108 timing and 36 lifecycle processes passed. The independent replay also passed. Borrowing a child won all 108 one-leaf comparisons in both runs. A snapshot won all 36 Ruby scans, 65 of 72 recorded Perl scans and 68 of 72 replayed Perl scans. Anonymous growth was at most 4 KiB in the fourth interval of 1,000 operations. Wider trees left much larger resident allocations after disposal.

The [PHP FFI comparison](php-recovery/README.md) traced an excess of 65,280 bytes to encoding repeated input arrays in PHP. The 24 paired runs covered two PHP versions, both load orders and both routes. A staged caller using named struct arrays had zero excess over the sampler and reproduced the full client results. Test it with varied layouts and application workloads before adopting it. Retain the original caller in the matrix.

## Client evidence and boundaries

| Installed client | Recovery and isolation exercised | Memory or remaining boundary |
| --- | --- | --- |
| [C11](native/README.md) | Both library orders, ownership transfer, allocation faults, fork refusal and parent recovery | [RSS and glibc](footprint/README.md) omit an exact Lean byte count |
| [C++20](native/README.md) | Exception unwinding, lifetime checks and fork refusal | RSS and glibc, no general asynchronous cancellation result |
| [Rust](native/README.md) | Invalid lifetimes at compile time, transfer, release and thread refusal | RSS and glibc, no independent fork claim for this binding |
| [CPython](python/README.md) | Two interpreter versions, failed allocation, deferred release, fork and interpreter isolation | [Traced Python allocations and RSS](footprint/README.md) cover different memory |
| [Ruby](ruby/README.md) | Two interpreters, exceptions and nonlocal returns, thread and fork refusal | [Wide trees and repeated operations](script-costs/times.md), Linux x86-64 Fiddle convention |
| [Perl](perl/README.md) | Threaded and unthreaded builds, fork refusal, callback exit and shutdown | [Interpreter controls](script-costs/times.md), XS built per interpreter |
| [.NET](dotnet/README.md) | Allocation failure, exceptions and thread affinity | Keep release on the owning thread. A continuation can switch threads |
| [Java](jvm/README.md) | Wrong route, visit exception, failed snapshot and recovery | [Managed and process samples](managed-costs/times.md) include JVM warmup |
| [Kotlin](jvm/README.md) | Separate public types, wrong route, exception and failed snapshot | Same JVM limits, separate caller and timings |
| [PHP FFI](php/README.md) | Both 64-bit CLIs and library orders, nested exits, memory limit, uncaught exception, Fiber suspension and abandonment. PHP 8.2 also refused inherited Views after fork and the parent recovered | [Measured PHP heap and glibc](php-recovery/README.md). PHP 8.5 lacked pcntl. A raw native callback can still pin a View |
| [Node.js](node/README.md) | Both import orders, relocation, altered inputs, worker clone refusal, failed allocation, retired session | One private process per live session. The copy path launches separate processes |
| [Strict TypeScript](node/README.md) | Separate compiled clients with 35 invalid uses, both import orders and the live failure probes | [RSS includes a separate child reading](access.md). The client shares Node's runtime model |
| [Browser JavaScript](browser/README.md) | Changed Wasm rejection, stale and foreign Views, failed cloning and retirement | One linked module. Proxy traps may execute during validation |
| [React](browser/README.md) | Superseded effect retired, one current commit and verified unmount | JS heap shared with the page. The scan runs inside the active effect |
| [Dedicated worker](browser/README.md) | Stop with a live root, restart in a fresh worker and verify the detached result | No worker heap counter. Termination discards the worker |
| [WIT/WASI](wit/README.md) | Post-return, stale handles, fault recovery, fork refusal and store disposal | Process samples include Wasmtime and native Lean imports |
| [PHP-Wasm](php-wasm/README.md) | Node.js and [headless Chromium](php-wasm-browser/README.md) agreed on the 2,402 checks. A separate recursion probe differed on whether the harness attempted a refresh | The PHP heap counters returned zero. Use a secure context in Chromium. Load both extensions before a visit and retire the instance on a fatal error |

## Remaining acceptance checks

1. **Application budgets.** Select an application revision and a repeatable user action for each target. Measure the fraction spent in the affected calls, including transport, setup and teardown. The [earlier browser cases](../m6/browser/README.md) and workload probes do not establish this fraction across 17 profiles. There is no approved per-application threshold here.
2. **Retained memory.** Pair independent process runs over repeated sessions with native allocation totals and retained host objects after collection. RSS includes shared code and allocator pools. The 32 MiB WebAssembly memory in the [browser measurements](footprint/samples.md) gives capacity. A final count of zero handles cannot rule out a leak elsewhere.
3. **Fault coverage.** Require direct evidence for each applicable stale or foreign handle, malformed value, alias, duplicate transfer, failed conversion, allocation failure, interruption, shutdown and fork case. The table identifies the observed scope. A fork test in C does not qualify each binding. A browser worker restart establishes replacement in a fresh realm. Native fork and library-order tests have no direct equivalent in a single linked browser module.
4. **Runtime limits.** Do not extend the two PHP FFI entries to a raw callback or a Zend deployment. The [extension comparison](php-replay/README.md) saw signals in 81 of 400 unloadable processes. Multi-request PHP, cross-thread use and fatal PHP-Wasm recovery need separate deployment checks. Keep the Node process model and browser module model explicit when checking runtime identity.

Discard any comparison if the output, route, package, ownership counts or recovery checks differ from the expected result. The [replay guide](README.md#replay-from-this-directory) verifies each evidence family separately. No support tier, public package or CI budget changes here.
