# Proven Lean Dijkstra demo

This demo rewrites the core of [fetburner/coq-dijkstra](https://github.com/fetburner/coq-dijkstra) in Lean 4, compiles the executable core to WebAssembly, and uses it from an interactive browser grid. The Lean implementation is generic: it accepts any finite directed graph with natural-number edge weights. Only `workbench.mjs` knows that this particular interface is a grid.

The upstream source analyzed for this port is commit `1ca9e67958e61f7159c46206720e0013a4e5e3c3` (2021-03-02). Its single `Dijkstra.v` theory defines accumulated path cost, the label-setting recursion, and a proof that the resulting paths are shortest under increasing, monotone edge-cost extension.

## What was ported

The Lean version uses ordinary addition on natural edge weights, the standard specialization used by Dijkstra:

| Coq declaration | Lean counterpart |
|---|---|
| `cost_of_path` | `costOfPath` |
| `cost_of_path_cons` | `costOfPath_cons` |
| `cost_of_path_increase` | `costOfPath_increase` |
| `cost_of_path_rcons` | `costOfPath_rcons` |
| `shortest_path` | `ShortestPath` |
| `dijkstra_rec` | `dijkstraLoop` / `dijkstraRec` |
| `dijkstra_rec_correct` | `dijkstraRec_correct` |
| `dijkstra` / `dijkstra_correct` | `dijkstra` / `dijkstra_correct` |

There is one deliberate specification change: a finite graph can have an unreachable target, so Lean returns `Option (List Nat)`. Every `some path` is proven to satisfy `ShortestPath`; `none` represents no certified route.

The port uses a proof-carrying result. The label-setting loop builds distances and predecessors. Before returning a path, executable Lean checks a certificate consisting of:

- a zero label at the source;
- the triangle inequality for every edge;
- a valid source-to-target walk; and
- equality between the walk cost and the target label.

`certificate_shortest` proves these conditions imply global minimality against every alternative walk. `dijkstraRec_correct` and `dijkstra_correct` establish the generic list-backed API. `csrFeasibleLabelsCheck_sound` proves the direct checker may skip rows already capped at the target cost, and `dijkstraCsr_correct` connects the CSR implementation used by the Wasm export to the same graph specification. There are no `sorry` declarations. The proof module is checked on every build, while Lean erases proofs from the Wasm artifact.

For maximum edge weights up to 4095, the executable uses compressed sparse rows and a cyclic queue with at most 4096 buckets. This search runs in `O(E + WV)` time for maximum weight `W`. Larger weights use the existing binary-heap search over the graph's adjacency view, so full Uint32 weights do not request billions of buckets. Both routes use the same proved CSR certificate. Certificate validation is `O(V + E)`, skips rows already capped at the target cost, and checks the returned path directly against CSR.

## Files

- `DijkstraCore.lean` — generic executable graph algorithm and CSR export; imports only `Init` so it can use the small Wasm runtime.
- `Dijkstra.lean` — ported lemmas and correctness proofs over the exact core definitions.
- `ShortestPath.lean` — validates the graph and exposes `prepare`, `prepareBytes`, and `query` through a generated npm package.
- `runtime.mjs` — generic weighted compressed-sparse-row JavaScript API.
- `workbench.mjs` — grid-to-graph conversion and UI behavior, mounted by the demo's page on the documentation site.
- `benchmark.mjs` — deterministic end-to-end benchmark for the compiled API.
- `../shared/proof-services.mjs` — shared syntax highlighting, browser-side receipt verification, and Lean checker links.
- `generate-proof-audit.mjs` — creates the source-hash receipt after Lean accepts the proof module.
- `runtime/` — installed `@lean-gallery/dijkstra` bundle, Wasm component, package record and proof receipt. The loader and runtime are shared with the other [package demos](../packages.md).

The browser boundary uses compressed sparse row (CSR) arrays: `offsets` has one row boundary per vertex, while parallel `targets` and `weights` arrays describe the edges. Zero-weight edges and the full Uint32 weight range are supported. Small-weight searches and certificate checks traverse CSR directly; the large-weight heap route constructs an adjacency view. The direct certificate is proved sound for the generic graph model, and `dijkstraCsr_correct` connects both routes to the same `ShortestPath` specification.

The browser API requires at most one edge to each target within a CSR row. It rejects parallel edges instead of interpreting their weights inconsistently. Both one-shot calls and `prepareShortestPath` snapshot input arrays before awaiting initialization. Each prepared solver owns its graph independently, returns copied paths, and exposes an idempotent `dispose()` method. Calling a disposed solver throws.

## Build and run

From the repository root:

```sh
bash demos/lean-dijkstra/build.sh --proof-only
npm --prefix site-smgen run build
npm --prefix site-smgen run preview
```

Open `/demos/lean-dijkstra/` on the printed preview URL. This uses the checked-in package. To regenerate it, follow the [gallery setup](../packages.md#rebuild) and run `bash demos/lean-dijkstra/build.sh --package`. The build installs both archives offline and runs [example.mjs](example.mjs). The cheaper route is `[0, 1, 2]`.

The example calls `prepare` with ordinary arrays. The grid uses `prepareBytes` with three packed little-endian UInt32 vectors. Both return an optional graph. Call `query` with the graph and two vertex IDs, then dispose the graph in a `finally` block.

The proof section works offline: it displays both Lean files and verifies their SHA-256 hashes against `runtime/proof-audit.json`, which the build emits only after the pinned Lean compiler accepts `Dijkstra.lean`. It offers two optional interactive checks using the same self-contained source:

- [Lean 4 in your browser](https://github.com/cauli/lean4-wasm-in-browser) runs the real compiler and kernel locally in a Web Worker. Its first run downloads a large Wasm compiler and library bundle. The source travels in the URL fragment rather than to a proof-checking server. After the checker reports `Ready`, click `Run Code`; appended `#check` and `#print axioms` commands make both the generic and optimized CSR theorems visible rather than leaving an empty output pane.
- [Lean Web](https://github.com/leanprover-community/lean4web) runs Lean server-side and exposes its experimental Comparator workflow. The launcher supplies two separate inputs: a challenge containing the identical generic core and the exact `dijkstraCsr_correct` statement with an intentional `sorry`, and a solution containing the full proof. Private helper markers are removed from both inputs because Comparator compiles them under different filenames and Lean otherwise gives them different private names; this changes visibility, not their definitions. Comparator can therefore compare the theorem for the implementation actually exported to Wasm instead of reporting an empty challenge. Its result is meaningful only after the user inspects and trusts the challenge; it checks soundness of returned paths, not a stronger reachability/completeness claim.

## Verify

```sh
source scripts/env.sh
LEAN_PATH=build/demos/lean-dijkstra/generated:demos/lean-dijkstra \
  lean demos/lean-dijkstra/Tests.lean
node --test demos/lean-dijkstra/test.mjs
```

The build also validates the emitted Wasm with `wasm-tools`.

## Benchmark

Run the compiled Lean/Wasm implementation across deterministic weighted grid graphs:

```sh
node demos/lean-dijkstra/benchmark.mjs
```

The command-line benchmark reports cold initialization separately, warms each workload 50 times, then measures 100 calls per graph by default. It validates every returned path and reports minimum, median, and p95 latency. The proof page also runs a prewarmed 100-request browser benchmark against an independent JavaScript Dijkstra when the benchmark panel approaches the viewport. Its graph is converted to Lean once before timing, just as the JavaScript solver receives prepared typed arrays. Each timed sample includes the certified Lean search and result transfer. The command-line benchmark continues to measure the one-shot API end to end, including CSR transfer.

For machine-readable output or a fixed sample count:

```sh
node demos/lean-dijkstra/benchmark.mjs --json
LEAN_DIJKSTRA_BENCH_ITERATIONS=10 node demos/lean-dijkstra/benchmark.mjs
node demos/lean-dijkstra/benchmark.mjs --assert
```

`--assert` applies conservative median-latency budgets and reports every regression before exiting with an error. The budgets catch reintroducing per-edge CSR expansion, dense edge probing, linear minimum selection, and repeated graph-wide work while retaining headroom over the recorded reference timings.
