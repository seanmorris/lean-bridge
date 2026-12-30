# Ownership and cleanup

Most ordinary-package calls return a number, string, boolean, or copied byte array. Those values need no Lean-specific cleanup. APIs that return a cache, bucket, or prepared solver also return a resource that must be released.

Use the release's public API to decide who owns a result. Do not add a runtime lifecycle to an API that does not expose one.

## Three lifetimes

| API result | Owner | End of lifetime |
| --- | --- | --- |
| A pure scalar or copied byte result | Application host value | Normal host memory management. |
| A prepared local solver, cache, or bucket | The caller that created it | Its public `dispose()` method. |
| The initialized shared runtime module | Its JavaScript realm and module graph | End of that realm, such as worker termination. |

Reviewed native and managed packages can expose other resource wrappers. Use the cleanup operation in that language's generated API, such as an explicit close operation or a scoped wrapper. The [consumer guides](../consume.md) show the appropriate pattern for each release profile.

## Borrow a child View

The experimental [Ticket](../../demos/ticket-views/README.md) and
[YAML](../../demos/lean-yaml/views/README.md) adapters let JavaScript and
TypeScript callers read part of a Lean value while its owner is live.
Choose what should survive the next step.

| What you need | What to keep | What to release |
| --- | --- | --- |
| Several reads in one scope | The borrowed child | Dispose the scope after the last read. |
| A live child after the scope closes | A new owner from `child.retain()` | Dispose the new owner when finished. |
| Data to store or send to another worker | A detached copy from `child.snapshot()` | The copy needs no cleanup. |

In the [conditional Ticket lookup](../../demos/ticket-views/README.md#read-a-label-by-serial-number),
each read calls Lean. Repeated calls to `scope.primary()` return the same
child. Closing the scope releases its lease and leaves the caller’s Bundle
usable. Closing the last shared Bundle owner or consuming it also expires
the child. Retain the child before that happens if you need it later.

In the [YAML example](../../demos/lean-yaml/README.md#plain-values-and-live-views),
the parse result owns the stream. A named lookup borrows a child. An edit
with `withKey` or `withIndex` passes a live replacement back to Lean and
returns a new owner. Dispose both owners in `finally` blocks. The original
remains readable until you dispose it. Keep live Views in their own worker.

### When to copy a collection

If you need one child, read it through the View and take a snapshot before
closing the owner. If you need every item, try one snapshot of the collection.
It avoids a separate call for each item.

In one local Node.js test with a 128-item YAML sequence, parsing and reading
one item took 1.05 ms through a View and 1.57 ms with a copy. Reading all
128 items through separate snapshots took 14.97 ms. Copying the result took
1.54 ms and taking one array snapshot took 1.69 ms. These medians include
parsing and, for Views, disposal. The best choice depends on how much of
the result you read.

The [roadmap](../roadmap.md#implementation-milestones) describes the checks
that generated Views will need. Today the Ticket and YAML examples provide
these helpers themselves.

## Release a prepared solver

This repository-local example owns an immutable graph until the query is finished. Run it from the checkout root with the maintained Dijkstra artifacts present:

```js
import { prepareShortestPath } from './demos/lean-dijkstra/runtime.mjs';

const solve = await prepareShortestPath({
  vertexCount: 2,
  offsets: Uint32Array.of(0, 1, 1),
  targets: Uint32Array.of(1),
  weights: Uint32Array.of(7)
});

try {
  console.log(JSON.stringify(solve(0, 1))); // [0,1]
} finally {
  solve.dispose();
}
```

The adapter snapshots the input before awaiting initialization and returns copied paths. Changing the original array afterward does not edit this prepared graph. Its `dispose()` is idempotent; calling the solver after disposal throws.

## Handle navigation during preparation

In a UI, keep an active flag or revision for the owner. If preparation finishes after that owner leaves, dispose the returned handle immediately. If preparation finishes while it is still active, retain the handle and release it in cleanup.

Do this for success and failure paths. A canceled benchmark should not leave a prepared problem allocated. A resize observer, animation frame, timer, or pointer capture also needs an owner and cleanup even though it is not a Lean resource.

The React workbenches use [a scoped controller owner](../../demos/shared/workbench-scope.mjs) for these lifetimes. Its [unit tests](../../demos/shared/workbench-scope.test.mjs) cover late results and cleanup failures; the browser lifecycle checks exercise repeated navigation against the compiled adapters.

## Keep mutable state separate from snapshots

An LRU cache and a token bucket change after each operation. A prepared trace instead repeats a captured workload from its defined initial state. Those are different APIs even when they appear in the same demo.

Store application inputs for navigation restoration, not native resources. Recreate the resource through its public constructor and replay only the state the API permits. The [algorithm reference](../reference/algorithms.md) links each factory's exact contract.

Next, [check the integration](trust-boundaries.md) or read how [runtime sharing](shared-runtime.md) differs from resource ownership.
