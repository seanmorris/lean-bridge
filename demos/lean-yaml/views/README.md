# YAML Views

Use the installed owned package with `yamlViews(bindings)` from `api.mjs`.
The ordinary copy API remains available. A synchronous parse returns an
owner whose `unwrap()` borrows the stream. Keep the owner until all reads
finish and dispose it in a `finally` block.

## Repeated reads

The first named lookup or edit on a mapping validates all its keys and
builds a lazy index of source positions. Lean sorts only hash collisions
and compares the exact key text. Iteration, positional reads and snapshots
still use the original ordered pairs, including duplicate and complex keys.

For each parent, `get`, `at` and `keyAt` reuse successful borrows until
the owner is disposed. A repeated read checks the lease and needs no Wasm
call or worker message. Each operation also remembers one missing position
or short key (up to 128 UTF-16 code units). Distinct children still consume
resource slots. A retained or edited owner has its own lifetime and cache.
Every `snapshot()` makes a fresh copy.

Run `node lookup-benchmark.mjs` beside the installed package and `api.mjs`
for first, distinct and repeated reads on 1, 128 and 512 keys. The report
uses microseconds per read. It excludes parsing, snapshots and disposal.
Use `benchmark.mjs` with both packages for end-to-end timings.

## Dedicated workers

Use `connectYamlViews` from `async.mjs` with a fresh module Worker running
`worker.mjs` in browsers or `worker-node.mjs` in Node. The worker belongs
exclusively to this connection. The browser example in `async-consumer.mts`
shows the complete lifecycle. When using Vite, select ES worker output and
an ESNext build target for the installed Wasm module.

An asynchronous parse resolves to an owned stream and rejects invalid YAML.
`at`, `keyAt`, `get` and `entries` borrow from that owner. Disposing the
owner expires its children. Use `retain` to keep a child independently.
`withKey` and `withIndex` use live values from the same worker and return
new owners. `snapshot` returns a detached typed copy. Only snapshots,
scalar answers and local references cross the message boundary.

Use `await api.close()` when finished. An already aborted signal prevents
dispatch. Aborting a dispatched request or exceeding the per-call timeout
(default 30 seconds) terminates the worker, rejects outstanding requests
and expires all Views on that connection. Create a new worker to recover.

After installing the owned archive and its runtime, copy these modules
beside the install and run `node async-installed.mjs` for the two-worker
ownership, edit, cancellation and timeout checks. The browser consumer
edits a sequence, releases the original and checks an exact bigint.

The React example in `react-consumer.mts` renders one field from the
replacement worker after forcing timeout and stale-reference checks.
Its effect cancels outstanding work and closes the connection when the
input changes or the component unmounts.
