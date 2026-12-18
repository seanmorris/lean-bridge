# Airport gates: Hopcroft–Karp matching

Successful results contain compatible, disjoint pairs and a vertex cover of equal size. Every possible matching fits within that bound.

Supply UInt32 endpoints and an optional initial matching (empty array for none). Layered breadth-first search and disjoint shortest augmentations stop when no further pair is found. Invalid seeds and failed certificates return errors. The upper bound proof applies to successful outputs, not to search completeness. The implementation favors small graphs: scanning edge lists and revisiting failed paths can take exponential time rather than the optimized textbook bound. Tests exhaust every 3×3 graph.

## Check and use

From the repository root with the pinned toolchain:

```sh
bash demos/lean-matching/build.sh --proof-only
node --test demos/lean-matching/test.mjs
```

The [consumer](example.mjs) uses only generated public exports. See [gallery builds](../packages.md) for the offline npm install, shared runtime, and reproduction instructions. The browser benchmark measures a 12 by 12 compatibility graph, including package calls and excluding module initialization.

[Algorithm reference](https://github.com/networkx/networkx/blob/d95fe96a2a3b2122622e8938631e79afc705577b/networkx/algorithms/bipartite/matching.py) (BSD-3-Clause; the reference also credits CC BY-SA 3.0 material). The Lean code and independent JavaScript check were written for this repository; no reference source was copied.
