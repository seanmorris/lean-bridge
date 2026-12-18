# Five-host Ledger IO: candidate evidence and preflight

The [hosted run](https://github.com/seanmorris/lean-bridge/actions/runs/48138240896/job/147732451062)
and its [independent replay](npm-ledger.json) qualify **10 immediate IO cases**:
five hosts on each author route. The two clean builds on each route produced
identical package bytes. The archived and relocated clients observed actual
state changes, not just the types of the returned values. To repeat the replay:

```sh
node scripts/replay-candidate-npm-ledger.mjs "$CANDIDATE_CHECKOUT" \
  48138240896 /tmp/ledger-replay.json
```

Use a new output filename. The typed-error and terminal-fault requirements
are separate from these 10 cases.

The [paired fault run](https://github.com/seanmorris/lean-bridge/actions/runs/48144000975/job/147752896714)
passed on the original packages, including all three browser engines. Its
[independent replay](npm-ledger-faults.json) qualifies **20 additional cases**:
the EIO and declared-error signatures. It observed eight native callback
finishes before each fault and none afterward. In the worker case the parent
continued making successful calls after each of the four workers retired.

```sh
node scripts/replay-candidate-npm-ledger-faults.mjs "$CANDIDATE_CHECKOUT" \
  48144000975 /tmp/ledger-faults-replay.json
```

The two author routes use the same Lean functions but start from different inputs.
The ordinary project selects its exports by name. The reviewed project uses the
[saved interface](../../../tests/fixtures/candidate-npm-consumers/ledger-io.binding-ir.json)
from the original reviewed package. Neither route derives its expectations from
the other route's build.

The [original reviewed receipt](../npm-synchronous-io-delivery-20261126/reviewed.package-set.json)
identifies the component archive by SHA-256:
`cd2c8f926b113b3b5b12584410736732cb97ac7caf9b5d4989c8c961ed2bb76a`.
Its `package/metadata/review.binding-ir.json` hashes to
`542c7314e486ebb1825e38c07eef53124eca91e84703cea4e7beb6f985804c7a`.
The fixture is stored compactly; the author helper restores the exact original
bytes and checks that digest before handing them to Lean.

Run the [preflight](../../../scripts/preflight-candidate-npm-ledger.mjs) from the verifier checkout:

```sh
node scripts/preflight-candidate-npm-ledger.mjs "$CANDIDATE_CHECKOUT"
```

To replay the historical packages as a control, add a second argument: the
directory containing `ordinary/packages/npm` and `reviewed/packages/npm`.
The preflight verifies both original component/runtime receipts, installs
offline with lifecycle scripts disabled, and executes the 45 public Ledger
checks in Node before and after moving each installation. They distinguish an
immediate state change, an error returned as data, and a typed error thrown
by Lean. The original source trees and both relocated installations matched.

This historical control does not earn candidate release credit. The hosted
receipt above supplies the separate candidate builds and installed runs.

## Distinguishing a declared error from a terminal fault

An ordinary typed error must leave the package usable. An unexpected guest
fault must retire its heap: even a sibling package cannot continue making
calls. These are different guarantees. The first Ledger job checks recoverable
errors; it cannot qualify the EIO and declared-error signatures by itself.

The [paired consumer](../../../scripts/run-candidate-npm-ledger-faults.mjs)
uses the original Ledger and Ticket uploads and refuses to pair components
unless they require the same runtime identity **and the same runtime archive
bytes**. It never compiles Lean or modifies either package. Four fresh heaps
cover both import orders and both callback behaviors (return normally after a
fault, or propagate it). The dedicated worker also verifies its unaffected
parent can keep using its own heap. A green local test on historical packages
does not add candidate cases.

The test-only [283-byte diagnostic](../../../tests/fixtures/candidate-npm-consumers/ledger-fault.json)
matches the original [candidate C fixture](../../../tests/fixtures/javascript-wasm-callback-io/fault.c).
To reproduce it with the pinned Emscripten 6.0.6 toolchain, set
`WASM_LEAN_INCLUDE` to the **browser runtime's** Lean header directory:

```sh
emcc -O2 -fPIC -fwasm-exceptions -sSIDE_MODULE=2 -Wl,--no-entry \
  -Wl,--export=initialize_BridgeTestFault \
  -Wl,--export=lean_bridge_9a08ea85b538463aadcffcde \
  -I "$WASM_LEAN_INCLUDE" tests/fixtures/javascript-wasm-callback-io/fault.c \
  -o fault.wasm
sha256sum fault.wasm
```

Expected SHA-256: `13ff90868ddcb9a22825ebe19bca7ba32dc23817cabc50d06090719342d77c85`.
This file is only loaded by the test application and is not shipped in the
Ledger, Ticket or runtime package.
