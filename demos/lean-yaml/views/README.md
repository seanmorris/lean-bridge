# YAML Views

Use the installed owned package with `yamlViews(bindings)` from `api.mjs`.
The ordinary copy API remains available. A synchronous parse returns an
owner whose `unwrap()` borrows the stream. Keep the owner until all reads
finish and dispose it in a `finally` block.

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
