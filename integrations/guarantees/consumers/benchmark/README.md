# What does checking an input cost?

Suppose a form contains an interval. You can pass it straight to `width`,
check it before accepting the form, or keep the checked copy for repeated
calculations. All three paths reject a reversed interval. They do different
amounts of work when the input is valid.

```js
import { width } from "intervals";
import { width as checkedWidth } from "intervals/checked";

const form = { lo: 3n, hi: 10n };
width(form);                              // Check and calculate.
checkedWidth(checkedWidth.create(form)); // Check first, then calculate.
const saved = checkedWidth.create(form);
checkedWidth(saved);                     // Reuse the original checked copy.
```

Use a separate check when you need to report an error before the operation
or preserve the input you accepted. If you only need one calculation, the
ordinary call already checks the rule. A checked copy doesn't cache the
answer. A checked ticket doesn't keep its owner alive.

## Reproduce the comparison

Follow the [npm installation steps](../README.md#reproduce-the-checks).
Use Node 22.24.0 and set `out` to the directory containing the ordinary and
reviewed handoffs. Run these commands from the repository root:

```sh
bench=integrations/guarantees/consumers/benchmark
node "$bench/benchmark.mjs" "$out"
node --test "$bench/measurements.test.mjs"
```

The first command writes a new JSON report to standard output. The second
checks the [recorded run](measurements.json), including the script hashes,
component and runtime archive hashes, observed call counts, cleanup, and
statistics. The benchmark needs npm and the local archives, not Lean or
network access. It creates temporary offline installations and removes them
after the run.

## Local measurements

This run used Node 22.24.0 at idle scheduling priority on one CPU of a
shared Linux host. It’s a cost breakdown, not a release baseline. No
performance budget changed.

Each cell shows **median / p95 in microseconds** except the last column,
which counts temporary bridge allocations per iteration. The table uses
the default authoring route with the borrowing package, except for the
last row, which requires the transfer package. The JSON also includes
both applications built from the reviewed interfaces.

| Workload | Ordinary elapsed | Ordinary CPU | Checked elapsed | Checked CPU | Allocations, ordinary → checked |
| --- | ---: | ---: | ---: | ---: | ---: |
| Check and call | 31.2 / 80.0 | 25.7 / 34.4 | 66.6 / 221.3 | 49.6 / 78.3 | 5 → 10 |
| Reuse a checked interval | 24.5 / 70.9 | 23.3 / 35.1 | 25.1 / 57.0 | 22.8 / 37.1 | 5 → 5 |
| Reversed interval | 81.9 / 123.6 | 57.7 / 67.4 | 72.5 / 123.6 | 57.5 / 70.9 | 5 → 5 |
| Valid callback | 46.1 / 102.1 | 36.7 / 50.8 | 57.1 / 171.2 | 54.2 / 75.9 | 4 → 7 |
| Rejected reply | 79.5 / 141.4 | 64.4 / 84.8 | 126.8 / 168.6 | 81.9 / 108.4 | 4 → 7 |
| Rejected fallback | 51.5 / 111.5 | 41.5 / 64.1 | 48.3 / 108.2 | 37.9 / 56.6 | 3 → 3 |
| Borrow, read, and release | 250.1 / 396.7 | 151.8 / 209.4 | 185.5 / 614.8 | 153.9 / 238.2 | 46 → 55 |
| Transfer, read, and release | 146.6 / 409.5 | 128.9 / 210.5 | 228.7 / 564.7 | 166.5 / 268.6 | 45 → 57 |

In this run, checking a new interval before each calculation doubled
the allocation count. Reusing a checked copy brought it back to five.
The separate validation is useful when you need to keep a snapshot.
It isn't a shortcut for doing the calculation once.

Across the four processes, importing the first package took 704–918 ms
including startup. The shared runtime archive was 1,681,595 bytes, and
the individual component archives ranged from 18,047 to 230,860 bytes.

The JavaScript heap used 30.7–30.8 MiB after imports. Both transfer runs
reached 50.0 MiB immediately after measurement. After closing the ticket
component, yielding one event-loop turn, and collecting garbage, all four
heaps used 33.5–33.6 MiB. Process RSS remained higher, at 273–308 MiB.
The diagnostic runs each reported 17,760,256 bytes of Wasm linear memory
at shutdown and zero live handles, identities, or frames.

## What runs

The [installer](benchmark.mjs) verifies each package-set receipt and
requires identical runtime archives. Each application imports intervals,
callbacks, and one ticket package. The borrowing and transferring packages
are different builds of `owned-aggregates@1.0.0`. Loading both in one
runtime would be an identity conflict, even though the npm names differ.
We run each combination with the default exports and again with the
author’s reviewed interface. Both expose ordinary and checked calls.

The [workloads](cases.mjs) include valid and reversed intervals, a valid
callback, a rejected reply, and an invalid fallback. The callback runs
once for a valid request and once for a rejected reply. A rejected fallback
must stop the operation before the callback runs. Each ticket iteration
creates a ticket, borrows or transfers it, checks its serial number, and
releases the remaining handles. Reusing a consumed ticket would measure
an error instead of a transfer.

The [timing process](run.mjs) records each import separately. The first
import includes shared runtime startup. Later imports use that runtime.
Memory snapshots after garbage collection report process RSS, JavaScript
heap usage, and external memory in bytes. These can overlap; don’t add them
together. Archive sizes are compressed bytes, not memory consumption.

Each path runs 256 warmup iterations before 24 measured batches. A batch
contains 512 calls or 128 ticket lifecycles. The two paths alternate which
runs first. Each raw sample is the batch duration divided by its iteration
count, rounded to nanoseconds. The median and p95 are the 12th and 23rd
sorted samples. The p95 describes **batch averages**, not the slowest
individual calls. Elapsed time includes scheduling delays. Main-thread
CPU time omits time waiting for the CPU and work on other threads.

## Check for duplicate work and leaks

A [separate diagnostic process](observe.mjs) observes the installed
runtime factory. It counts the JavaScript bridge’s temporary allocation
requests, requested bytes, frees, validation requests, and operation
dispatches over 32 iterations. These are not all JavaScript or Lean heap
allocations. No observer runs during timing.

A successful checked call validates once and dispatches once. A saved
interval needs only the dispatch. For rejected inputs, an ordinary call
can enter the adapter and fail before running the Lean operation.
A failed precheck sends no operation dispatch. Ticket cases include the
constructor and serial lookup, so they expect three operation dispatches.
Lifecycle messages such as releasing a handle don’t count as
method dispatches.

After each diagnostic group, the runner requires balanced allocation and
free counts, no live handles, no active frames, and no live owned identities.
Closing the ticket component must leave no attached owned components and
the runtime must report that it can shut down. Linear memory can remain
allocated after cleanup. The recorded byte count measures its capacity,
not the number of bytes still in use.
