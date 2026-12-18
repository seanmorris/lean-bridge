# Returned values from relocated WIT applications

An installed native SDK that needs new linker flags does not qualify a default deployment. The Workshop and Meters packages tested here are different: both ship a host executable. It can load its own libraries after moving the installation, with no author tools, relinking, or loader overrides. Each check uses both author routes and authenticates the original hosted upload before launching anything.

**A returned Lean closure.** The [Meters producer](https://github.com/seanmorris/lean-bridge/actions/runs/48480763100) built two independent copies on each author route. A [new guest](../../../tests/fixtures/candidate-wit-meters/closure-lifecycle.wat.in) created two closures from a pair of boxes, then released the record and its original box handles. The first closure still selected 23 for true and 19 for false. After closing it, invoking it returned the declared `closed` error. The second closure still selected both boxes and could be closed and released independently.

A guest declaring the wrong returned resource type was rejected at `select-meter`; a guest declaring `u32` instead of `bool` was rejected at the closure's `invoke` method. Two deliberately incorrect runtime checks also failed: expecting the opposite captured value, and expecting a different post-close error. The [receipt](wit-closure-deployment.json) applies only to `wit-wasi/closure/{ordinary-source,reviewed-ir}/result`. The captured `Pair` is an **owned** record; its use does not establish the inventory's *copied record* contract.

**A UInt64 result.** `Jobs.cursorCounts` returns the number of stream pulls in the high word and closes in the low word. The [Workshop producer](https://github.com/seanmorris/lean-bridge/actions/runs/48485748511) shipped the exact launchers used here. Their [stream guest](../../../tests/fixtures/candidate-wit-exchange/stream-delivery.wat.in) checked the initial zero and later observed 8,589,934,593 (two pulls and one close), or 12,884,901,890 after cancellation (three pulls and two closes). Truncating the native return to 32 bits failed the guest's counter check. Declaring a signed 64-bit result failed at the public `cursor-counts` import. The [receipt](wit-uint64-deployment.json) supplies deployment evidence for the two `uint64/result` positions. It is not a claim that this counter generates every UInt64 value or that it tests a UInt64 argument, field, or callback.

To repeat the checks, use the verifier checkout, `wasm-tools` 1.245.1, the original ZIPs and two unused report filenames:

```sh
export LEAN_BRIDGE_WASM_TOOLS=/absolute/path/to/wasm-tools
node scripts/replay-candidate-wit-closure.mjs "$METERS_UPLOAD" meters-closure.json
node scripts/replay-candidate-wit-counter.mjs "$WORKSHOP_UPLOAD" workshop-counter.json
```

The Meters upload is artifact 16370162525; Workshop is 16373246056. No Lean compiler or GitHub credentials are needed for the replay. The original installed behavior evidence remains in the ledger; these checks supply only the missing default deployment witnesses.
