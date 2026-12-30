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

## View objects

A **View** is a handle to a Lean value. For example, if you only need
one leaf of a tree, you can ask Lean for that child and copy just the
leaf. The rest of the tree stays in Lean.

An **owned View** keeps its value alive. A **borrowed View** lets you
read a child while its owner is open. If you close the owner first,
the next read through that child fails.

| Operation | Result | When to use it |
| --- | --- | --- |
| Read a child or look up a key | A borrowed View | You can finish the read before the owner closes. |
| Retain a child | A new owned View | You need the child after the original owner closes. |
| Take a snapshot | A detached value in your language | You need to store the data or send it to a worker. |
| Edit a supported field or element | A new owned View | You want the original and updated values to coexist. |

Close each owner when you finish. A retained View still belongs to its
session or runtime. A snapshot survives the end of the session.
These experimental APIs vary by language. Use the guide for your caller.

- [JavaScript and TypeScript](#borrow-a-child-view) and [workers](#keep-a-view-in-its-worker)
- [Browser pages, React, and dedicated workers](#browser-view-sessions)
- [C, C++, and Rust](#native-view-lifetimes)
- [Python](#python-view-sessions), [Ruby](#ruby-view-sessions), and [Perl](#perl-view-sessions)
- [.NET, Java, and Kotlin](#managed-view-sessions)
- [Native PHP and PHP-Wasm](#php-view-sessions)
- [WIT/WASI through Wasmtime](#wasmtime-sessions)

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

## Ruby View sessions

In the [experimental Ruby gem](../roadmap.md#installed-ruby-and-perl-packages),
`VoGraph::Views` manages a session. Pass the path to the installed SDK
as the first argument to this script.

```ruby
require "vo_graph"

package = VoGraph::Package.new(ARGV.fetch(0), order: [:copies, :views])
views = VoGraph::Views.new(package)
begin
  tree = { kind: :children, xs: [{ kind: :leaf, n: 17 }] }
  root = views.root(VoGraph::Views::TREE, tree)
  child = views.child(root, 0)
  kept = views.retain(child)
  root.close
  result = views.snapshot(kept, :tree)
  kept.close
ensure
  views.destroy
end
raise "unexpected leaf" unless result == { kind: :leaf, n: 17 }
```

Use one authoring route per process. Keep the libraries loaded until
the process exits. A collected View queues a release for the owning
thread. Call `close` explicitly when other code depends on its timing.

## Perl View sessions

The [experimental Perl archive](../roadmap.md#installed-ruby-and-perl-packages)
uses `Math::BigInt` for Lean natural numbers. Keep a reference to the root
while reading a borrowed child. Dropping the last reference can close the
root before you read the child.

```perl
use strict;
use warnings;
use LeanBridge::Probe;

my $session = LeanBridge::Probe::Session->new;
my $leaf = LeanBridge::Probe::Tree::Leaf->new(n => Math::BigInt->new(17));
my $tree = LeanBridge::Probe::Tree::Children->new(xs => [$leaf]);
my $root = $session->tree($tree);
my $kept = $root->child(0)->retain;
$root->close;
my $result = $kept->snapshot;
$kept->close;
$session->close;
die "unexpected leaf" unless $result->n == 17;
```

Use the interpreter that opened the session. A forked child or a cloned
Perl interpreter cannot reuse the session. Take a snapshot before moving
the data elsewhere.

## Managed View sessions

These examples use the experimental Linux packages. Keep the session
and its Views on the thread that opened the package. To send a result
to another thread, take a snapshot first.

### C# with a local NuGet package

An `await` can resume on another thread. If your application uses a
thread pool, send each operation to a dedicated thread that owns the
package. Finish disposal there before returning from the program.
The process exit handler ran on a different thread in the .NET 8 test.

```csharp
var package = new VoGraph.Package(sdkDirectory);
using var views = new VoGraph.Views(package);
using var root = views.Root(VoGraph.Views.Tree, tree);
var copy = views.Snapshot(root, "tree");
```

### Java with an installed JAR

For a tree with at least one child, this method copies only the first
child. The return value survives the end of the session.

```java
import org.leanbridge.probe.*;

class Example {
    static Tree firstChild(Tree tree) {
        try (var session = Views.open();
             var root = session.tree(tree);
             var child = root.child(0)) {
            return child.snapshot();
        }
    }
}
```

### Kotlin with an installed JAR

Kotlin uses its own tree classes. This function retains a child, closes
the root, and then reads the child through its new owner.

```kotlin
import org.leanbridge.probe.Live
import org.leanbridge.probe.kotlin.Tree

fun firstChild(tree: Tree): Tree = Live.open().use { session ->
    val saved = session.tree(tree).use { root ->
        root.child(0).use { child -> child.retain() }
    }
    saved.use { it.snapshot() }
}
```

The Java and Kotlin examples use JDK 22 with
`--enable-native-access=ALL-UNNAMED` and `-Dvo.sdk=/path/to/package`.
Use the SDK that matches the JAR. Load a single route in each process.

If a visit callback throws, all three packages wait for native cleanup
before passing the exception back to the caller. The caller can then
read the View again or close it.

## PHP View sessions

In the [installed PHP experiments](../roadmap.md#installed-php-clients),
load the matching `Vo.php` client first. Pass the installed package
directory as `$directory`. The snapshot here is a PHP array. It survives
both the owner and the session.

```php
$views = new \Vo\Views(new \Vo\Package($directory));
try {
    $root = $views->root(\Vo\Views::TREE, [
        'kind' => 'children',
        'xs' => [['kind' => 'leaf', 'n' => 17]],
    ]);
    $child = $views->child($root, 0);
    $snapshot = $views->snapshot($child, 'tree');
    $child->close();
    $root->close();
} finally {
    $views->destroy();
}
echo $snapshot['n']; // 17
```

In native PHP, call `$views->visit($root, $callback)` while the root
is open. The FFI client holds a temporary owner for the visit.
A direct callback through `vo_visit` can strand a native pin if PHP
exits or exhausts memory. Keep the native libraries loaded for the
whole process.

After a fork, keep using the session only in the parent. On the
tested Linux PHP 8.2 CLI, the child could neither read an inherited
View nor open another session. The parent could still read and
release its Views. The PHP 8.5 CLI used here lacked `pcntl_fork`.

A zero owner count does not tell you how much memory PHP still
holds. From session 32 to 512, the FFI caller retained 65,280 bytes
above the measurement control while making input arrays. A local
variant used the struct names from the installed headers and showed
no excess in all 24 comparisons. These results cover repeated
128-leaf trees in one CLI process at a time.

In PHP-Wasm, load both extensions before starting a visit. On this
32-bit build, pass natural numbers above 2,147,483,647 as decimal
strings. Use `JSON_BIGINT_AS_STRING` when reading large JSON integers.
Close sessions before refreshing the request. Retire the instance after
a fatal error that prevents cleanup.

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

## Browser View sessions

In the [installed browser experiment](../roadmap.md#installed-browser-package),
`open()` starts a private Wasm instance for both copies and live Views.
This example keeps the tree in Lean while it reads the first child.
The snapshot stays usable after the session closes.

```js
import { open } from "@vo/browser-probe";

const { views } = await open();
let result;
try {
    const root = await views.tree({
        kind: "children",
        xs: [{ kind: "leaf", n: 17n }]
    });
    const child = await root.child(0);
    result = await child.snapshot();
    await child.close();
    await root.close();
} finally {
    await views.close();
}
console.log(result.n); // 17n
```

Call `await child.retain()` before closing the root if you still need a
live child in the same session. A retained View still belongs to that
Wasm instance. To send the result to a worker, use `postMessage(result)`.
The browser refuses to clone the live handle. In React, close the old
session during effect cleanup and ignore any late result from it.

Use plain data for dictionary inputs. The browser adapter checks
property descriptors and rejects getters without invoking them.
A JavaScript Proxy can run its own traps during that check.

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
