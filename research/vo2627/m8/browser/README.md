# Installed browser callers for recursive Lean values

**M8 · VO #2650 and #2651 · 30 December 2026**

[Compare the measured reads](report.html) · [Use a browser View](../../../../docs/concepts/ownership.md#browser-view-sessions) · [View the installation matrix](../matrix.html)

The page, React component and dedicated worker each opened a private Wasm instance and exercised all 26 copied operations, 5 dictionary operations and 7 live View sites. Chromium 151.0.7922.34, Firefox 153.0 and WebKit 26.5 ran the [ordinary](evidence/ordinary/results.json) and [reviewed](evidence/reviewed/results.json) packages. Every caller ran the full suites independently. The [earlier Ticket and YAML tests](../../m6/browser/README.md) cover separate packages.

| Suite | Successful assertions | Expected refusals | Total per caller, route and engine |
| --- | ---: | ---: | ---: |
| Copies | 732 | 89 | 821 |
| Dictionaries | 138 | 44 | 182 |
| Live Views | 55 | 46 | 101 |
| All | 925 | 179 | 1,104 |

The copy and dictionary records include refusals in `checks`. The View record counts successful assertions and refusals separately. Additional checks cover rejected Wasm bytes, effect cleanup, worker replacement and the documented example. The TypeScript compiler refused seven invalid uses for each route.

## Reading one leaf or all leaves

Each [measurement](measure.mjs) checked a 128-leaf tree in the browser page. The first workload read the last leaf. The second added all 128 values. Both routes in all three engines gave the same relative result. Borrowing a child had the lowest median for one leaf. One whole-root snapshot had the lowest median for the full scan.

The [ordinary](evidence/ordinary/page.json) and [reviewed](evidence/reviewed/page.json) raw records include six batches per workload and engine. Each batch rotated the order of three methods. The first workload used 64 reads per batch and the second used 8. The median uses the six batch means. Each read included the checksum check. The copy started from JavaScript data and returned a detached tree. The other methods started with a live root. Every borrowed child closed inside the timed loop.

The records also separate opening the Wasm instance, creating the root, passing it back, editing one element, missing an index, releasing the root and closing the session. The page verified both the changed tree and the unchanged original. All six sessions ended with 7,486 snapshots, 388 passes, zero owners, zero live handles and zero outstanding copy allocations. The separate [ordinary](evidence/ordinary/results-times.json) and [reviewed](evidence/reviewed/results-times.json) samples include a first copy and one batch of 64 single-leaf reads per method in each of the three callers.

The tests ran alongside other work on a shared Linux machine. Browser timer resolution can hide short operations. Use the relative results as a local observation. Retained heap, wider fault coverage and application performance remain open.

## Reading across a worker boundary

The [worker experiment](messages.mjs) kept the same tree in one dedicated worker. For the last leaf, a control message returned the index as a BigInt. A second request read the leaf in Lean. Both returned 127. For the full scan, every method returned 8,128. The page timed the whole request through checking the result. Opening and closing were recorded separately.

| Route | Browser | 128 requests | One worker loop | Worker sums a snapshot | Page sums a snapshot |
| --- | --- | ---: | ---: | ---: | ---: |
| Ordinary | Chromium | 31.35 | 11.075 | 1.125 | 1.525 |
| Ordinary | Firefox | 86.25 | 40.75 | 2.50 | 3.00 |
| Ordinary | WebKit | 34.25 | 9.00 | 2.50 | 2.50 |
| Reviewed | Chromium | 32.35 | 11.30 | 2.45 | 1.825 |
| Reviewed | Firefox | 90.75 | 47.75 | 4.50 | 4.00 |
| Reviewed | WebKit | 53.25 | 12.75 | 4.75 | 4.25 |

Each value is the median in milliseconds per scan over six batches of two scans. The first two methods each borrow, read and release 128 children. Moving those reads into one request reduced the median in every comparison. Taking a single snapshot reduced it further. Where to sum that snapshot depended on the run. Only detached values crossed the boundary.

The [ordinary](evidence/ordinary/messages.json) and [reviewed](evidence/reviewed/messages.json) records include six batches of 32 single reads, each with a separate control batch. The worker processed 2,225 requests including warmup and lifecycle calls. All six sessions ended with 3,806 snapshots and no live handles, owners or outstanding copy allocations. The [interactive report](report.html) shows each batch separately.

## Package and lifetime checks

[Lowering](lower.mjs) rechecks all three M3 generator receipts and reproduces the M5 contract and M6 component identity. It gives wasm32 its own target and route identity. [The link](link.sh) places the 32-bit copy adapters and View owner table in a single module with the actual Lean 4.37.1 browser archives. There is no dynamic library order for this static link. The eight [Std modules](../wasm-std/README.md) compile from matching source into browser objects. The browser supplies random token bytes through `crypto.getRandomValues`.

Two clean builds on each route produced identical Wasm and npm archive bytes for that route. The routes have different identities. After removing the producer directories, [installation](install.mjs) used an empty npm cache, moved the installation, verified its nine files, checked [the TypeScript caller](consumer.mts) and bundled only the installed API. The [browser harness](browser.mjs) served the bundle on loopback. Every engine rejected a modified Wasm response before module initialization.

- [The page and React caller](page.mjs) check the same public methods. React closes an earlier session on remount, refuses its stale handle and ignores the late reply. Exactly one result reaches the new component.
- [The worker](worker.mjs) can post a snapshot. The browser refuses to clone a live View. A forced termination with a live root is followed by a new worker and new instance. This tests replacement, without claiming that cleanup code ran in the terminated worker.
- [The shared cases](cases.mjs) reuse independent M4, M5 and M6 assertions in each caller. A visit retains a temporary owner and releases it after the callback settles. After injected allocation errors, the live root still works. The test retires a session with a pending read and checks that subsequent operations fail.
- The dictionary tests found zero ordinary getter calls. Browser reflection invoked six deliberately throwing Proxy traps. Use plain data. The Node-only proxy detection guarantee does not carry over to browsers.

## Replay

Use `bash run.sh check` with Python 3, GNU coreutils and util-linux to verify the saved records. In the combined ZIP it also checks both copies of each package, including all file digests. Open `report.html` locally to inspect the access measurements.

For a fresh installation run `bash run.sh install`. The ZIP contains `packages/{ordinary1,ordinary2,reviewed1,reviewed2}`. To use another root set `BROWSER_PACKAGES` to its absolute path. Set `TOOLS_ROOT` to the project with its pinned dependencies, and `PLAYWRIGHT_BROWSERS_PATH` to the installed browsers. This run used Node 22.24.0, npm 10.9.9, TypeScript 5.9.3, Vite 8.2.1, React and React DOM 19.2.8 and Playwright 1.62.1. Set `WEBKIT_BIN` to override the WebKit executable. The snippet test reads the ownership guide in the ZIP or full checkout. A sparse checkout can supply its path with `OWNERSHIP_GUIDE`.

To build from source use the full Git checkout with the original dependencies. Put the verified Lean 4.37.1 compiler and `wasm-tools` on PATH. Set `TARGET` to the matching standard browser runtime with its source, headers, Init, runtime and libuv archives. Set `EMSDK` to the Emscripten 6.0.6 installation. Run `bash run.sh build`. The script builds twice per route, removes each temporary producer and replays both installations. The [ordinary](evidence/ordinary/release.json) and [reviewed](evidence/reviewed/release.json) records pin the runtime, compiler inputs, projection, profile receipts, module and archive hashes.

Set `WORK` to a new absolute directory to retain the clients and fresh measurements. Timings vary and are excluded from the exact result comparison. The ZIP omits the toolchains and browsers.
