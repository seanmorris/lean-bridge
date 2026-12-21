# Install order and dependency cycles

Copy the four supplied archives (dependencies, topological-sort, tarjan, and the shared runtime) into an empty `feed/` directory. In a Node 22 or newer project, run `npm install --offline --ignore-scripts ./feed/*.tgz`. Save this as `plan.mjs` and run `node plan.mjs`:

```js
import { analyzeDependencies } from "@lean-gallery/dependencies";

const nodes = ["schema", "api", "app", "docs"];
const edges = [["schema", "api"], ["api", "app"]];
const plan = await analyzeDependencies({ nodes, edges });
console.log(plan.kind, plan.vertices);

const blocked = await analyzeDependencies({ nodes, edges: [...edges, ["app", "api"]] });
console.log(blocked.kind, blocked.vertices); // one loop, last points back to first
console.log(blocked.cyclicComponents);       // [["api", "app"]]
```

Each pair points **from prerequisite to dependent**. Resolve versions and choose optional dependencies before calling this function. The library orders the graph you supply. It never fetches or installs a dependency.

Use unique, nonempty string IDs or nonnegative safe integers. IDs come back unchanged, even for isolated nodes. The number 42 and the string "42" identify different nodes. Repeated edges count once. A self-loop blocks installation. Malformed arrays, pairs, and IDs reject with a TypeError. Duplicate IDs, missing endpoints, and oversized graphs reject with a RangeError. Runtime errors reject the call; they never stand for a cycle.

For `kind: "order"`, `vertices` contains each node once with prerequisites first. Otherwise `vertices` gives one directed cycle, without repeating its first node. Neither sequence is canonical. Removing one edge may leave other cycles.

`components` partitions all nodes by mutual reachability. `cyclicComponents` contains groups with multiple members and singletons with self-loops. Group membership does not give an order around a cycle.

The Lean theorems `solveGraph_total`, `solve_order_correct`, and `solve_cycle_correct` cover the finite graph supplied to the ordering solver. Tarjan's `exported_same_iff` equates label equality with mutual reachability for in-range nodes, and `solve_maximal` proves maximality. The adapter maps IDs, converts the same edges into two wire formats, and groups the labels. Tests cover those JavaScript steps. The included TypeScript declarations require TypeScript 5.4 or newer.
