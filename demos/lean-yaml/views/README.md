# YAML Views

Use the installed owned package with `yamlViews(bindings)` from `api.mjs`.
The ordinary copy API remains available. A synchronous parse returns an
owner whose `unwrap()` borrows the stream. Keep the owner until all reads
finish and dispose it in a `finally` block.

Choose a View to inspect a few fields or repeatedly access a child. For a full
traversal, start with `parse` and work on the copy. A subtree's `snapshot()`
returns detached data. Call `retain()` to keep a live child independently of
its parent. The [Ticket example](../../ticket-views/README.md) uses the same
owner rules and calls Lean for each scalar read.

## Install the adapters

[Build the copy package](../README.md#build) first. Keep the same shell
open at the repository root so `$work/upstream` still points to the
L4YAML checkout. Stage the View package from that checkout and give it
its own output directory.

```sh
node demos/lean-yaml/views/stage.mjs "$work/upstream" "$work/views-source"
lean-bridge build --project "$work/views-source" --target npm --output "$work/views-release"
```

Both packages must use the same runtime. In Bash, install the copy
package and runtime together, then include just the component archive
from the second build. Keep the relative paths of the adapters so their
imports resolve. The last command runs the installed example.

```bash
app="$work/app"
mkdir -p "$app/demos/lean-yaml/views" "$app/demos/shared"
printf '{"private":true,"type":"module"}\n' > "$app/package.json"
(
  cd "$app"
  npm install --offline --ignore-scripts --no-audit --no-fund \
    ../release/packages/npm/*.tgz ../views-release/packages/npm/@lean-bridge-yaml-views-*.tgz
)
cp demos/shared/view-scope.mjs "$app/demos/shared/"
cp demos/lean-yaml/views/*.{mjs,mts} "$app/demos/lean-yaml/views/"
(cd "$app" && node demos/lean-yaml/views/installed.mjs)
```

## Repeated reads

The first named lookup or edit on a mapping validates all its keys and
builds a lazy index of source positions. Lean sorts only hash collisions
and compares the exact key text. Iteration, positional reads, and snapshots
still use the original ordered pairs, including duplicate and complex keys.

For each parent, `get`, `at`, and `keyAt` reuse successful borrows until
the owner is disposed. Each operation also remembers one missing position
or short key (up to 128 UTF-16 code units). Distinct children still consume
resource slots. A retained or edited owner has its own lifetime and cache.

Both adapters remember the first successful `size` and `kind` reads, including
a size of zero. For `snapshot()`, they keep a private copy of null, boolean,
float, signed 64-bit integer, and short string values (up to 128 UTF-16 code
units). Larger values and whole collections go back to Lean on every read.
Every snapshot is detached, including nested float tags and signed zero.

Cache hits still check liveness. A repeated synchronous `get` checks the
parent and child handles, including lightweight Wasm status checks, without
dispatching a component operation. Worker hits check the signal and local
owner and send no message. Pending calls stay separate so each caller keeps
its own cancellation behavior. A failed read can be retried while the owner
is live. Closing the owner retires its cache.

Run `node demos/lean-yaml/views/lookup-benchmark.mjs` in that project for
first, distinct, and repeated reads on 1, 128, and 512
keys. The report gives microseconds per read, with parsing and disposal
outside the timers. It measures scalar snapshots separately from lookups.
Use `benchmark.mjs` with both packages for end-to-end timings.

## Dedicated workers

Use `connectYamlViews` from `async.mjs` with a fresh module Worker running
`worker.mjs` in browsers or `worker-node.mjs` in Node. The worker belongs
exclusively to this connection. The browser example in `async-consumer.mts`
shows the complete lifecycle. When using Vite, select ES worker output and
an ESNext build target for the installed Wasm module.

For a page that displays a single field, keep the parsed document in the
worker and send a snapshot of that field to the page. Save the input text
if the user may need to retry. A snapshot of one field is enough to keep
displaying its last value, but it cannot reconstruct the rest of the
document after a timeout.

An asynchronous parse resolves to an owned stream and rejects invalid YAML.
`at`, `keyAt`, `get`, and `entries` borrow from that owner. Disposing the
owner expires its children. Use `retain` to keep a child independently.
`withKey` and `withIndex` use live values from the same worker and return
new owners. `snapshot` returns a detached typed copy. Only snapshots,
scalar answers, and local references cross the message boundary.

Use `await api.close()` when finished. An already aborted signal prevents
dispatch. Aborting a dispatched request or exceeding the per-call timeout
(default 30 seconds) terminates the worker, rejects outstanding requests
and expires all Views on that connection. Create a new worker to recover.

Run `node demos/lean-yaml/views/async-installed.mjs` for the two-worker
ownership, edit, cancellation, and timeout checks. The browser consumer
edits a sequence, releases the original, and checks an exact bigint.

The React example in `react-consumer.mts` renders one field from the
replacement worker after forcing timeout and stale-reference checks.
Its effect cancels outstanding work and closes the connection when the
input changes or the component unmounts.
