# WIT/WASI through Wasmtime

**VO #2645 · First M8 installation checks · 30 December 2026 · Linux x86-64**

Both authoring routes passed in both library orders. The [matrix](../matrix.html) records copies, dictionaries and live Views separately. This is an experimental Component Model embedding with native Lean imports. Applications need the supplied host and native libraries. A standalone WASI command and other platforms remain outside these results.

## What ran

Each of two clean builds per route produced the same files and archives for that route. We removed the build directories and compiled four independent callers using only the installed headers and libraries. Each process loaded one Lean runtime. The [ordinary](evidence/ordinary/results.json) and [reviewed](evidence/reviewed/results.json) reports agree.

| Caller | Checks per order | Expected refusals | Successful post-return checks | Traps |
| --- | ---: | ---: | ---: | ---: |
| Copies | 701 | 80 | 172 | 6 |
| Dictionaries | 203 | 13 | 19 | 8 |
| Live Views | 2,897 | 333 | 1,285 | 297 |
| Raw Wasmtime values | 104 | 13 | 4 | 1 |

Checks include assertions about results and recovery. An invalid input can be refused before creating a store. The last two columns count calls in the measured sessions. The View caller also opens a second session for cross-session tests. The raw caller counts both of its sessions.

- [The generator](generate.mjs) verifies the M3 ordinary or reviewed WIT plan and uses the existing typed node tables, converters and canonical ABI forwarding code. It preserves all 26 original signatures, adds the five M5 dictionary operations and uses the M6 metadata for seven live sites. The two routes share the same component bytes. The release records bind each to its own SDK, source plan and host library.
- [The two builds](build.sh) validate the component and check it against the generated WIT world with `wasm-tools component targets`. The 25 resource operations include typed roots, snapshots, immutable edits, lookup, pass-back, transfer, close and a guarded visit.
- [The installer](install.py) checks the engine, nine WIT files and the full native installation. The host embeds the same component it ships. The tests reject 14 changes to WIT packages or routes in addition to the native checks. The verifier checks the dependency paths, both library orders and the absence of direct native graph or View calls in each consumer.
- [The caller adapter](callers.py) routes the M4, M5 and M6 fixtures through installed Wasmtime helpers. The WIT copy owns its converted output after releasing temporary native allocations. The [visit test](visits.c) rejects recursive entry and disposal during a callback. The [raw caller](arena.c) checks malformed references, cycles, unreachable nodes, invalid scalar encodings, shared children, fork refusal and independent results after session disposal.

## Lifetime

The [session](session.c) owns a Wasmtime engine, compiled component, linker and native View context. Each API call gets a new store. A component resource can refer only to the arguments or pending output of that call. Between calls the host keeps the native View token and validates it against its original thread and context. Keep a parent open while reading a borrowed child. Call `wit_retain_view` before closing the parent to make the child independent. A transfer invalidates existing borrows and the original owner. A ticket can be taken once.

Wasmtime 42.0.1 runs canonical post-return automatically. The component counts the hook and checks both the scratch pointer and nesting depth. Before destroying a successful store, the host requires exactly one completed reset. A trapped call discards its store. An injected error after lifting a new owner rolls it back before publication. An explicit shutdown test leaves one View for session disposal and checks that a detached snapshot remains readable.

## Timing observations

[Timing table](times.md) values are microseconds. [Ordinary](evidence/ordinary/times.json) and [reviewed](evidence/reviewed/times.json) retain nanoseconds and result sums. Each route ran nine fresh processes. Opening a session includes creating the engine and compiling the component. The first copy and root creation are separate. The warm tests keep the same compiled session. Every operation still uses a disposable store.

The [workload](timing.c) uses a tree with 128 leaves numbered 1 through 128. It rotates six cases for three warm-up rounds and nine scored rounds. The table reports medians of process medians. The last column counts wins in column order.

- For one leaf, compare copying the tree, creating a fresh root and reading a child, and reading a child on an existing root. All three return 64. Reading from the existing root won in all 18 processes.
- For a complete scan, compare copying the tree, snapshotting the existing root once, and reading every child separately. All three sum to 8,256. One snapshot won in all 18 processes.

During a [replay from the ZIP](replay-times.md), documentation checks shared the two CPUs. Reading one leaf on an existing root was fastest in all 18 processes. For full scans, one snapshot was fastest in 16 processes and copying was fastest in 2. Both tables report microseconds.

Creating and disposing the existing root are outside the warm read measurements. These are low-priority runs on two shared CPUs. They do not measure application speedups, heap retention or the cost of opening a new process.

## Replay

Use the combined ZIP on Linux x86-64 with Python 3.11, Node 22.24.0, GCC 12.2, binutils 2.40, Bash, GNU tar, gzip, coreutils and util-linux. Installations use Wasmtime 42.0.1 and Lean 4.37.1 from the archives. The recorded tool digests require matching binaries.

```bash
bash run.sh check
bash run.sh install
bash run.sh measure
```

`check` validates source pins, result records, store accounting, 36 negative controls and the timing table. `install` reconstructs both route installations in a private temporary directory. `measure` also prints a fresh timing table. Override the archive locations with absolute paths in `NATIVE_PACKAGES` and `WIT_PACKAGES`. The ZIP contains one copy per route of each reproducible package.

To rebuild the WIT overlays, run `bash run.sh build` in a full checkout. Provide the verified native packages, the Wasmtime C distribution in `WASMTIME_HOME` and wasm-tools 1.245.1 in `WASM_TOOLS_BIN`. The [native guide](../native/README.md#replay) explains how to reproduce the underlying SDKs. The independent release records assume trusted local files and a private installation directory. They are unsigned. Full M8 release qualification remains open.
