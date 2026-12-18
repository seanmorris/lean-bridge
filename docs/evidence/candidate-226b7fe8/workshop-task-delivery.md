# When cancellation wins

Workshop returns a task while a Lean worker waits for its application's callback.
The [downstream clients](../../../tests/fixtures/candidate-workshop-delivery)
hold that callback open, give the event loop another turn, and call the binding
while the task is still pending. Only the first cancellation may win. Resolving
the old callback must not inspect the late result or settle the task again.
A fresh call must complete, and cancelling it afterward must return false.

Node runs plain JavaScript and separately executes the strict TypeScript client.
Both repeat after the installation moves. The browser page, mounted React
component and dedicated worker use the same released packages. React also
unmounts during an outstanding call and checks for a late update.

The [client runner](../../../scripts/run-candidate-workshop-delivery.mjs)
opens the [already accepted Workshop upload](npm-workshop-objects.json).
For each author it verifies both independent builds against the original
package receipt, runtime inventory, installed declarations and Wasm binaries.
It then installs the component and matching runtime offline. No Lean or Wasm
rebuild is necessary. These checks target task and cancellation delivery;
they do not exercise iterators or establish another effect signature.

```sh
node scripts/run-candidate-workshop-delivery.mjs "$CANDIDATE_CHECKOUT" build/workshop-node.json --node-only
```

A Node-only report is not evidence for any browser host.

The [five-host job](https://github.com/seanmorris/lean-bridge/actions/runs/48133025900/job/147713990886)
and [independent replay](workshop-delivery.json) both passed.
Each of Chromium, Firefox and WebKit observed zero late React updates after
unmount. The ledger counts 20 signatures: two operations, two authoring
routes, and five downstream hosts. It does not multiply that count by the
number of browsers or installations.

```sh
node scripts/replay-candidate-workshop-delivery.mjs "$CANDIDATE_CHECKOUT" build/workshop-replay.json
```
