# Airport gates: Hopcroft–Karp matching

You can keep your scheduler and use Lean to check its answer. In the airport demo, choose **As computed** and **Check with Lean**. The JavaScript scheduler supplies an assignment and marks flights or gates that touch every compatible pair. These marks form a vertex cover. Each mark can account for at most one assigned pair, so the number of marks is an upper bound. An assignment that reaches the bound is optimal.

Try removing a mark or double-booking a gate. Lean rejects the proposal and the board stays unchanged. **Recompute with Lean** starts a new search on the original graph with no initial assignments.

## Check a result from another solver

Use the two tarballs from the verified npm handoff for `@lean-gallery/matching` 1.1.0. Start in an empty directory, with `feed` pointing to its absolute `release/packages/npm` path. Installation and execution need Node.js and npm, not Lean.

```sh
npm install --prefix . --offline --ignore-scripts --no-audit --no-fund \
  "$feed"/lean-bridge-runtime-*.tgz "$feed"/@lean-gallery-matching-1.1.0.tgz
```

Save [example.mjs](example.mjs) in that directory and run `node example.mjs`. Two flights compete for the same gate. The checker accepts one pair with one marked gate, then rejects an attempt to park both flights there.

The host creates `graph(options)` from its own list of allowed pairs. Keep that handle separate from the solver's output. Each side has its own unsigned 32-bit identifiers. For a proposal with pairs and two lists of marked IDs, call:

```js
const { pairs, left, right } = proposal;
const result = api.check({ graph, pairs, left, right });
```

Use only `result.ok`, which contains the submitted pairs in order. A missing edge, a repeated endpoint, an uncovered option, or unequal counts give `result.error`. A malformed value such as a negative identifier can throw during conversion. Neither failure permits applying the proposal. Reuse the graph for additional checks and call `graph.dispose()` when finished.

In [Proof.lean](Proof.lean), `checked_optimal` proves that the accepted pairs are exactly the ones submitted, belong to the graph, use distinct endpoints on each side, and have the same size as the supplied cover. No valid matching is larger. The theorem does not assume that the external search is correct.

## Search with Lean

Supply UInt32 endpoints and an optional initial matching (empty array for none). Layered breadth-first search and disjoint shortest augmentations stop when no further pair is found. Invalid seeds and failed certificates return errors. The upper bound proof applies to successful outputs, not to search completeness. The implementation favors small graphs: scanning edge lists and revisiting failed paths can take exponential time rather than the optimized textbook bound. Tests exhaust every 3×3 graph.

## Check and use

From the repository root with the pinned toolchain:

```sh
bash demos/lean-matching/build.sh --proof-only
node --test demos/lean-matching/test.mjs
```

To produce the handoff locally, run `bash demos/lean-matching/build.sh --package` with the [gallery build prerequisites](../packages.md). The hosted gallery uses a specialized shared runtime.

## Compare costs

Run `node demos/lean-matching/benchmark.mjs` for the 12 by 12 graph in the browser benchmark. Both searches produce a matching and a cover. The benchmark checks each witness and compares pair counts because different optimal assignments can tie.

The report separates JavaScript search, graph upload and disposal, certificate checking on a resident graph, and the combined JavaScript and Lean path. Checking includes moving the certificate into the package and returning the accepted pairs. Lean's own search also returns the steps used for the animation. The measurements exclude initialization and rotate the order of operations over five warm-up rounds and 100 measured rounds.

[Algorithm reference](https://github.com/networkx/networkx/blob/d95fe96a2a3b2122622e8938631e79afc705577b/networkx/algorithms/bipartite/matching.py) (BSD-3-Clause; the reference also credits CC BY-SA 3.0 material). The Lean code and independent JavaScript check were written for this repository; no reference source was copied.
