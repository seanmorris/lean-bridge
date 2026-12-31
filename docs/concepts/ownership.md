# Ownership and cleanup

A number, string, or copied byte array returned by Lean belongs to your
application. Those values need no Lean-specific cleanup. You can use
a copied result even after the runtime that produced it has stopped.

A prepared solver works differently. It keeps the graph in Lean so that
you can ask for several routes without sending the graph again. When the
last query finishes, release the solver. You can still use the paths you
copied out of it. The [solver example](#release-a-prepared-solver) puts
that cleanup in a `finally` block so it runs even if a query throws.

## Three lifetimes

| API result | Owner | End of lifetime |
| --- | --- | --- |
| A pure scalar or copied byte result | Application host value | Normal host memory management. |
| A prepared local solver, cache, or bucket | The caller that created it | Its public `dispose()` method. |
| The initialized shared runtime module | Its JavaScript realm and module graph | End of that realm, such as worker termination. |

Reviewed native and managed packages can expose other resource wrappers. Use the cleanup operation in that language's generated API, such as an explicit close operation or a scoped wrapper. The [consumer guides](../consume.md) show the appropriate pattern for each release profile.

## View objects

A **View** is a handle to a value that stays in Lean. Imagine an editor
showing the tasks in a YAML file. When you select a task, the editor can
read its name without copying the rest of the document.

The parse result owns the document. A **borrowed View** of the selected
task depends on that owner. If the editor opens another file and closes
the first result, the next read through the borrowed View fails.

Before closing the document, decide what the next operation needs. A
details panel that will call Lean again can retain the task as an
**owned View**. A list of recently opened tasks only needs a copy of
each name. A **snapshot** gives the application that copy without
keeping the document or its session open.

| Operation | Result | Typical use |
| --- | --- | --- |
| Read a child or look up a key | A borrowed View | You can finish the read before the owner closes. |
| Retain a child | A new owned View | You need the child after the original owner closes. |
| Take a snapshot | A detached value in your language | You need to store the data or send it to a worker. |
| Edit a supported field or element | A new owned View | You want the original and updated values to coexist. |

Retaining a child makes it independent of the original owner, but it
still belongs to the same session or runtime. Close the retained owner
after the last call that uses it. If the session itself must close first,
take a snapshot while the child is still valid.

The Ticket and YAML demos provide their own adapters. The tree examples
use local test packages. You won't find them on a public registry.
Start with the [Linux build instructions](../../research/vo2627/m8/native/README.md#replay)
and follow the installation link for your language. The check commands
verify saved results. To run the examples yourself, build from a full
checkout or install the matching local archives. If the instructions
refer to an SDK, use the directory containing the installed headers and
libraries from the same build as the client. The ordinary and reviewed
builds use the same package names. Run each in a separate process.

Some clients let you **visit** a View by passing a callback. The client
keeps the value alive for the duration of the callback. This temporary
hold is called a **pin**. A retained View lets you keep using the value
after the callback returns.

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

| Application task | Value to keep | Cleanup |
| --- | --- | --- |
| Several reads in one scope | The borrowed child | Dispose the scope after the last read. |
| A live child after the scope closes | A new owner from `child.retain()` | Dispose the new owner when finished. |
| Data to store or send to another worker | A detached copy from `child.snapshot()` | The copy needs no cleanup. |

In the [conditional Ticket lookup](../../demos/ticket-views/README.md#read-a-label-by-serial-number),
each read calls Lean. Repeated calls to `scope.primary()` return the same
child. Closing the scope releases its lease and leaves the caller's Bundle
usable. Closing the last shared Bundle owner or consuming it expires
the child. Retain the child before that happens if you need it later.

The [YAML example](../../demos/lean-yaml/README.md#plain-values-and-live-views)
parses `tasks: [lint, test]`. The parse result owns the stream. Looking up
`tasks` borrows the sequence, and `tasks.at(1)` borrows the value `test`.
The call `tasks.withIndex(0, tasks.at(1))` returns a new owner for the
sequence `[test, test]`. You can still read `lint` at index zero in the
original sequence. This lets an editor preview the change before saving.

The replacement must come from the same runtime instance. Dispose the
edited sequence and the original parse result separately, including when
a later read throws. A failed edit leaves the original readable.

### Individual reads and full scans

For a single task name, follow the path to that field and take its
snapshot. For a search across every task, take one snapshot of the
sequence and search it locally. Each individual read may cross the
language boundary. A full scan can spend more time on those calls than
it would take to copy the collection once.

In the [Node.js measurements on Linux x86-64](../../research/vo2627/m8/access.md)
from 30 December 2026, the ordinary JavaScript package loaded the copy
library first. With a 128-leaf tree already open, reading one child took
0.22 ms, compared with 0.83 ms to take a snapshot and read that leaf.
For the full tree, reading the children separately took 14.03 ms.
Taking one snapshot and reading every leaf locally took 0.41 ms.

These medians exclude the cost of opening the tree. If your application
parses a document for each request, include that step in your own test.
The [YAML benchmark](../../demos/lean-yaml/README.md#plain-values-and-live-views)
includes parsing and disposal. It compares one field, a full scan, and
a snapshot of the sequence.

## Native View lifetimes

In the [native packages](../../research/vo2627/m8/native/README.md#using-an-installed-client),
reading a child borrows it from the root. Retain the child before
closing the root if you still need to call Lean with it.

In C, include `<probe.h>` and `<views.h>` from the installed package.
Suppose `runtime` is open and `child` is a borrowed tree View. This
example checks whether the child is a leaf. It closes the handle even
if the snapshot fails.

```c
probe_tree_t copy = {0};
int status = vo_snapshot_tree(runtime, child, &copy);
int closed = vo_close(runtime, &child);
if (status == VO_OK) {
    is_leaf = copy.kind == PROBE_TREE_T_KIND_LEAF;
    probe_tree_t_clear(&copy);
}
```

Here `is_leaf` is the caller's result variable. Use it only when
`status` is `VO_OK`. A read through an expired handle returns `VO_STALE`.
Check `closed` separately for a cleanup error. Closing the handle releases
the borrow. Clearing the snapshot frees the storage for the copied tree.

- In C++, move the View to transfer responsibility for cleanup. The wrapper
  prevents copying a live handle. The destructor releases the handle on
  normal scope exit and during exception unwinding. The wrapper throws
  if you use an expired borrow.
- In Rust, a borrowed child keeps the root borrowed until the child is dropped.
  The compiler rejects a caller that drops the root first. A retained
  child can outlive the root within the same session.

## Python View sessions

The [local Python wheels](../../research/vo2627/m8/python/README.md#replay)
expose `Session` in `lean_probe.views`. Install the runtime and client
wheels in the same environment. The client looks for the runtime beside
its own package and verifies it before opening either library.

Open a session and use its Views on the main thread of the main
interpreter. A session owns all its live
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

The inner `with` blocks close the borrowed child and the root before
`kept.snapshot()` runs. The retained handle makes that read possible.
The final assertion runs outside the session because `result` is an
ordinary Python value. If you only need that value, `child.snapshot()`
inside the innermost block avoids creating a second owner.

Use `with` or `close()` for predictable cleanup. If another thread drops
the last reference, the package queues the release for the main thread.
The next session operation drains that queue. You can also call
`lean_probe.views.collect()` on the main thread. A callback exception
reaches the caller after the visit releases its hold on the value.

The client rejects calls in a subinterpreter or a forked child. To send
the value to another process, take a snapshot and start a fresh interpreter.

## Ruby View sessions

In the [local Ruby gem](../../research/vo2627/m8/ruby/README.md#installed-archive-replay),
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

Keep the libraries loaded until the process exits. A collected View
queues a release for the owning thread. Call `close` explicitly when other code depends on its timing.

## Perl View sessions

The [local Perl archive](../../research/vo2627/m8/perl/README.md#build-and-install)
uses `Math::BigInt` for Lean natural numbers. Run the example with the
same Perl interpreter that built the XS extension. A build for a
threaded Perl can fail to load in a Perl without threads.

Keep a reference to the root while reading a borrowed child. Dropping
the last reference can close the root before you read the child.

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

These examples use the Linux packages. Keep the session
and its Views on the thread that opened the package. To send a result
to another thread, take a snapshot first.

### C# with a local NuGet package

Install the [local VoGraph package](../../research/vo2627/m8/dotnet/README.md#using-the-package)
and pass the matching SDK directory as the first argument to this .NET 8
console program. The comparison runs after the View and session close.

```csharp
using System;
using System.Collections.Generic;
using System.Numerics;
using VoGraph;

var package = new Package(args[0]);
var tree = new Dictionary<string, object?> {
    ["kind"] = "leaf", ["n"] = new BigInteger(17)
};
object? copy;
using (var views = new Views(package))
using (var root = views.Root(Views.Tree, tree)) {
    copy = views.Snapshot(root, "tree");
}
Console.WriteLine(Values.Same(copy, tree)); // True
```

The program runs on one thread. An `await` can resume on another thread.
In a thread pool application, send operations to a dedicated thread that
owns the package and disposes its Views before the program returns. The
.NET 8 test found that the process exit handler ran on a different thread.

### Java with an installed JAR

Install the [Java and Kotlin JARs](../../research/vo2627/m8/jvm/README.md#replay)
with JDK 22. Start the JVM with `--enable-native-access=ALL-UNNAMED` and
`-Dvo.sdk=/path/to/package`, using the matching SDK directory.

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

Use the [same JVM options](#java-with-an-installed-jar) with the Kotlin JAR.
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

If a visit callback throws, all three packages wait for native cleanup
before passing the exception back to the caller. The caller can then
read the View again or close it.

## PHP View sessions

Follow the [native PHP setup](../../research/vo2627/m8/php/README.md#replay)
to install the libraries and load the matching `Vo.php` client. Set
`$directory` to the installed package directory. The snapshot is a PHP
array. It survives both the owner and the session.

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
In the [PHP CLI tests](../../research/vo2627/m8/php/README.md#failure-and-cleanup),
passing the callback directly to `vo_visit` let PHP exit or exhaust
memory before native cleanup ran. The value stayed pinned and the
shutdown handler could not destroy the session. The tests ended with
the process, so they don't establish whether a server can reuse that
session. Keep the native libraries loaded for the whole process.

After a fork, keep using the session only in the parent. On the
tested Linux PHP 8.2 CLI, the child could neither read an inherited
View nor open another session. The parent could still read and
release its Views. The PHP 8.5 CLI used here lacked `pcntl_fork`.

### Memory after a native PHP session

After the last owner closes, PHP may still hold memory used to prepare
the inputs. In the [Linux CLI comparison](../../research/vo2627/m8/php-recovery/README.md#where-the-bytes-went)
from 30 December 2026, each session on PHP 8.2.36 and 8.5.10 read a
child of a 128-leaf tree, copied the tree, and released its handles. Between the 32nd and
512th sessions in one process, the PHP heap grew by 66,408 bytes.
A control process took the same measurements without opening more
sessions. Its heap grew by 1,128 bytes.

The extra 65,280 bytes came from the way the FFI caller built input
arrays. The same growth occurred without calling Lean. A local variant
that used the struct names from the installed headers showed no excess
above the control. When investigating memory growth, track the
caller's allocations separately from the number of live Lean handles.

### PHP-Wasm limits and recovery

The [PHP-Wasm package](../../research/vo2627/m8/php-wasm/README.md#replay)
provides `php8.4-vo_copies.so` and `php8.4-vo_views.so`. Load both before
starting a visit. Loading an extension inside the callback stopped the
Wasm instance in the test. If you use `PhpWeb` in a browser, open the
page in a secure context such as HTTPS. On this 32-bit
build, pass natural numbers above 2,147,483,647 as decimal strings. Use
`JSON_BIGINT_AS_STRING` when reading large JSON integers.

In the [PHP-Wasm 0.1.0 tests on Node.js](../../research/vo2627/m8/php-wasm-costs/README.md)
on 30 December 2026, PHP's memory manager was disabled. `memory_get_usage()` returned zero even with live trees, and
`memory_limit` did not stop allocations above the configured limit.
Measure memory from the host if you need to track this build's footprint.

Close sessions before refreshing a request. A refresh can remove the PHP
variables that refer to a session while the Wasm instance still holds
its allocations. In the [Chromium test](../../research/vo2627/m8/php-wasm-browser/README.md#a-fresh-request-and-failure-recovery),
a refresh after runaway recursion failed to restore the instance. If a
fatal error prevents cleanup, discard the instance and open a new session
in a fresh one.

## Wasmtime sessions

In the [C host for WIT/WASI](../../research/vo2627/m8/wit/README.md#replay),
open a session on the thread that will use it. The session owns the
compiled component and the Lean Views.
Each call gets a separate Wasmtime store. The resource passed to that
call is valid only in its store.

To use a child in a later call, retain it in the session before closing
the root. Here `s` is the open session and `child` is the borrowed View.

```c
vo_view kept = {0};
int status = wit_retain_view(s, child, &kept);
```

If `status` is `VO_OK`, closing the root leaves `kept` usable. On failure,
check that the original owner is still open before retrying.
Close the retained owner with `wit_close_view(s, &kept)` and the session
with `wit_dispose(&s)`. A detached snapshot stays readable after disposal.
Clear it with its generated helper.

During a visit, finish the callback before making another call or closing
the session. A call inside the callback returns `VO_BUSY`.

If a call traps, discard its store. The next call can use a fresh store
in the same session.

## Browser View sessions

In the [local browser package](../../research/vo2627/m8/browser/README.md#replay),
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
For example, if a preview and a search share one worker, canceling the
preview after dispatch can also interrupt the search. To retry, start a
new worker and open a new root from the original input or a saved copy.
The new worker rejects handles from the old connection.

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
