# Preparing the five-host Ledger IO check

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

This is preparation, **not** candidate release credit. VO #1224 still requires
matching independent candidate builds on both routes and execution in Node,
strict TypeScript, a browser page, a mounted React component, and a worker.
