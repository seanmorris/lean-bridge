# Performance by language and runtime

How much time does a call into Lean add to an application? To measure a small call, each consumer installs a generated package, creates a Lean object called `Box`, and reads the same number from it 100,000 times. The table shows the average time per read through the public API, including the work the binding does.

## Calls through installed packages

Each column is a GitHub Actions run. The headings show month, day, and time in UTC. The jobs ran on different Linux x64 machines. Compare a row across runs before drawing conclusions from differences between languages.

| Consumer | 12-20 07:22 | 12-20 02:33 | 12-17 21:13 |
| --- | --- | --- | --- |
| JavaScript (Chromium) | 253.0 ns (EPYC 9V74) | 415.0 ns (Xeon 8573C) | 266.0 ns (Xeon 6975P-C) |
| JavaScript (Node) | 429.9 ns (EPYC 7763) | 367.3 ns (Xeon 6975P-C) | 350.7 ns (Xeon 6975P-C) |
| TypeScript (compiled, Node) | 450.7 ns (EPYC 7763) | 367.2 ns (Xeon 6975P-C) | 281.2 ns (Xeon 6975P-C) |
| C | 485.5 ns (EPYC 7763) | 352.6 ns (EPYC 9V45) | 258.2 ns (Xeon 6975P-C) |
| C++ | 490.8 ns (EPYC 7763) | 333.0 ns (EPYC 9V45) | 259.4 ns (Xeon 6975P-C) |
| C# (.NET) | 506.6 ns (EPYC 7763) | 750.5 ns (EPYC 9V74) | 325.4 ns (EPYC 9V45) |
| Java (JVM) | 1.19 µs (EPYC 9V74) | 651.7 ns (EPYC 9V45) | 609.4 ns (Xeon 6975P-C) |
| PHP (native) | 394.6 ns (Xeon 6975P-C) | 713.0 ns (EPYC 7763) | 495.4 ns (Xeon 8573C) |
| PHP-Wasm | 11.34 µs (EPYC 9V74) | 13.81 µs (Xeon 6973P-C) | 14.40 µs (Xeon 8573C) |
| Python | 2.14 µs (EPYC 7763) | 1.19 µs (Xeon 6975P-C) | 1.23 µs (Xeon 6975P-C) |
| Ruby | 2.19 µs (Xeon 6975P-C) | 3.20 µs (Xeon 8370C) | 2.35 µs (EPYC 9V45) |
| Rust | 300.5 ns (Xeon 6975P-C) | 292.9 ns (Xeon 6975P-C) | 771.5 ns (EPYC 9V74) |

The Node tests use JavaScript in both cases. The TypeScript test compiles the caller before timing it. PHP-Wasm includes conversion of the integer result and the checksum. These are warm calls, not application startup times.

## Other workloads

Perl adds two unsigned 32-bit integers through its XS binding. The reported time per call comes from the median of nine warmed samples. WIT/WASI launches a Wasmtime host, loads the component, and reads the value once per invocation. Its time is the average of 20 invocations.

| Consumer | 12-20 07:22 | 12-20 02:33 | 12-17 21:13 |
| --- | --- | --- | --- |
| Perl · addition | 442.9 ns (Xeon 6975P-C) | 1.21 µs (EPYC 9V74) | 580.5 ns (EPYC 9V45) |
| WIT/WASI · process | 8.02 ms (Xeon 6975P-C) | 9.92 ms (Xeon 6973P-C) | 11.35 ms (Xeon 8573C) |

Consumer runs: 2026-12-20 07:22 UTC: [070416a3](https://github.com/seanmorris/lean-bridge/actions/runs/50596056962); 2026-12-20 02:33 UTC: [68ca1171](https://github.com/seanmorris/lean-bridge/actions/runs/50571008665); 2026-12-17 21:13 UTC: [3c2ce174](https://github.com/seanmorris/lean-bridge/actions/runs/50158980931). The links identify the tested revisions, which can differ from the branch heads for pull requests.

## Data conversion and callbacks

The following measurements come from a separate [performance workflow](https://github.com/seanmorris/lean-bridge/actions/runs/50746744274) on 2026-12-21, revision [97474982](https://github.com/seanmorris/lean-bridge/actions/runs/50746744274). The binding tests ran on Node v22.23.5 with a Xeon 8573C processor.

| Operation | Samples | Median | p95 |
| --- | --- | --- | --- |
| Call a Lean closure with one number | 40 | 365.7 ns | 653.6 ns |
| Read a retained object | 40 | 284.5 ns | 330.0 ns |
| Copy a record with 8 values | 30 | 17.14 µs | 28.02 µs |
| Copy a record with 1,024 values | 30 | 178.35 µs | 494.02 µs |
| Call back into JavaScript | 40 | 1.73 µs | 5.77 µs |
| Nested callback | 40 | 4.05 µs | 7.95 µs |

### What the samples measure

Each sample averages a batch of calls. The median is the middle sample. The p95 column shows the time at or below which 95% of the samples fell. The record tests round-trip numbers, bytes, and text. They include the operation itself, conversion in both directions, and checks on the result.

## Startup and memory

This test loads a chain of small libraries from local files with a warm filesystem cache. Each library adds a constant to an integer. The three phases below have separate timers. Each configuration ran once, so a shorter time for a larger chain may reflect timing variation.

| Libraries | Create runtime | Load libraries | First call |
| --- | --- | --- | --- |
| 1 | 14.13 ms | 35.14 ms | 54.05 µs |
| 3 | 13.25 ms | 4.78 ms | 4.51 µs |
| 10 | 13.00 ms | 10.41 ms | 2.64 µs |
| 50 | 10.66 ms | 122.14 ms | 2.68 µs |

With a shared runtime, the libraries use one WebAssembly memory. In the isolated configuration, each library gets its own runtime. File sizes cover the uncompressed runtime and modules in the shared test. Memory is allocated Wasm linear memory after the first call, not total process memory.

| Libraries | Files (bytes) | Shared (MiB) | Isolated (MiB) |
| --- | --- | --- | --- |
| 1 | 1,376,362 | 16.25 | 16.25 |
| 3 | 1,377,514 | 16.25 | 48.75 |
| 10 | 1,381,546 | 16.25 | 162.5 |
| 50 | 1,404,586 | 16.25 | 812.5 |

## Spatial queries

A spatial index starts with 24 points in two dimensions. The test checks 106 operations against expected results, including these queries and updates. The times below use the lazy-loading configuration.

| Operation | Samples | Median | p95 |
| --- | --- | --- | --- |
| Find the nearest point | 32 | 10.92 µs | 56.11 µs |
| Find points in a range | 16 | 15.38 µs | 553.62 µs |
| Insert a point | 8 | 37.12 µs | 202.84 µs |

## Compare equivalent work

Check what each call returns. For example, the [collision detection demo](../../demos/lean-sweep-and-prune/) times the construction of both output arrays. Counting collisions without returning the pairs would measure less work.

### Read the four numbers

Each demo reports the Lean median, Lean p95, JavaScript median, and relative cost. These measure a whole operation in your browser, not just a call through the binding. Open **How to read the chart** beside the graph for the sampling method.

## Run a useful comparison

The [recorded inputs and results](../evidence/benchmark-runs.json) include CPU models, durations, sample counts, and archive hashes. The tables show individual CI runs. A difference between two runs is a reason to repeat the measurement on the same hardware.

From a checkout with the [build tools](../lean/setup.md) installed, follow the [consumer checks](../contributing/testing.md) and the [performance workflow](../evidence/performance-ci.md). Use the same revision, workload, and runtime profile when comparing results.
