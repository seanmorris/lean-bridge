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

| What you need | What to keep | What to release |
| --- | --- | --- |
| Several reads in one scope | The borrowed child | Dispose the scope after the last read. |
| A live child after the scope closes | A new owner from `child.retain()` | Dispose the new owner when finished. |
| Data to store or send to another worker | A detached copy from `child.snapshot()` | The copy needs no cleanup. |

In the [conditional Ticket lookup](../../demos/ticket-views/README.md#read-a-label-by-serial-number),
each read calls Lean. Repeated calls to `scope.primary()` return the same
child. Closing the scope releases its lease and leaves the caller's Bundle
usable. Closing the last shared Bundle owner or consuming it expires
the child. Retain the child before that happens if you need it later.

In the [YAML example](../../demos/lean-yaml/README.md#plain-values-and-live-views),
the parse result owns the stream and a named lookup borrows a child.
When you call `withKey` or `withIndex`, Lean receives a live replacement
and returns a new owner. You can still read the original until you dispose
it. Dispose both owners in `finally` blocks and keep live Views in their
original worker.

### When to copy a collection

If you need one child, read it through the View and take a snapshot before
closing the owner. If you need every item, try one snapshot of the collection.
It avoids a separate call for each item.

In one local Node.js test with a 128-item YAML sequence, parsing and reading
one item took 1.05 ms through a View and 1.57 ms with a copy. Reading all
128 items through separate snapshots took 14.97 ms. Copying the result took
1.54 ms and taking one array snapshot took 1.69 ms. These medians include
parsing and, for Views, disposal.

A separate experiment used a generated View over a 128-leaf tree in Node
on Linux x86-64. Reading one leaf took 0.80–1.03 ms across four batches.
Reading every leaf individually took 16.70–20.11 ms, compared with
1.04–1.48 ms to take one snapshot and read all the leaves locally. These
are ranges of batch medians. They include creating and closing each root.
Opening the session once took an additional 17–21 ms.

In that experiment, passing a live child back to Lean required no snapshot.
An edit returned a new owner. A rejected edit left the original usable.
The [roadmap](../roadmap.md#implementation-milestones) tracks which
packages have passed these checks.

## Native View lifetimes

In the experimental Linux packages, reading a child borrows it from the
root. If you need the child after closing the root, call `retain()` while
the root is still open. The retained child has its own owner.

- In C, close a handle by address and clear a detached snapshot with its
  matching typed helper. A read through an expired handle returns `VO_STALE`.
- In C++, move the View to transfer responsibility for cleanup. The wrapper
  prevents copying a live handle. The destructor releases the handle on
  normal scope exit and during exception unwinding. The wrapper throws
  if you use an expired borrow.
- In Rust, a borrowed child keeps the root borrowed until the child is dropped.
  The compiler rejects a caller that drops the root first. A retained
  child can outlive the root within the same session.

The installed clients tested these lifetimes with both authoring routes.
See the [native installation results](../roadmap.md#native-installation-checks)
for the scope of the experiment.

## Python View sessions

The [experimental Python wheels](../roadmap.md#installed-python-wheels)
expose `Session` in `lean_probe.views`. Open a session and use its Views
on the main thread of the main interpreter. A session owns all its live
handles. Even a retained child expires when the session closes.

```python
from lean_probe import TreeChildren, TreeLeaf
from lean_probe.views import Session

with Session() as session:
    with session.tree(TreeChildren((TreeLeaf(17),))) as root:
        with root.child(0) as child:
            kept = child.retain()
    with kept:
        result = kept.snapshot()

assert result == TreeLeaf(17)
```

Use `with` or `close()` for predictable cleanup. If another thread drops
the last reference, the package queues the release for the main thread.
The next session operation drains that queue. You can also call
`lean_probe.views.collect()` on the main thread. A callback exception
returns to the caller after the native visit releases its pin.

The client rejects calls in a subinterpreter or a forked child. To send
the value to another process, take a snapshot and start a fresh interpreter.

## Wasmtime sessions

In the experimental WIT/WASI client, open a session on the thread that
will use it. The session owns the compiled component and the Lean Views.
Each call gets a separate Wasmtime store. The resource passed to that
call is valid only in its store.

Use `wit_retain_view` before closing a root if you need its child later.
Call `wit_close_view` for each owner and `wit_dispose` for the session.
A detached snapshot owns its data and stays readable after disposal.
Clear it with its generated helper. During a visit, finish the callback
before making another call or closing the session. Reentry returns
`VO_BUSY`.

The [installation checks](../roadmap.md#wit-and-wasmtime) cover resource
transfer, expired children, and cleanup after failed calls.

## Keep a View in its worker

In the generated browser experiment, a dedicated worker owns the live
Ticket or YAML resource. Send a snapshot to the page when you need plain
data. Keep a borrowed child only while its owner is open. Call `retain()`
to give it an independent lifetime within the same worker.

If a request is already canceled, the client rejects it before sending a
message, even for a cached read. Canceling a pending request or reaching
a timeout retires the connection and fails all outstanding requests.
To retry, start a new worker and open a new root. The new worker rejects
handles from the old connection.

In React, create the owner inside the effect. On cleanup, abort pending
work, dispose the owner, and close the connection. In the Ticket and YAML
tests, the effect ran three times. Cleanup aborted the middle request
before the worker replied, so only the first and last results reached
the page.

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
