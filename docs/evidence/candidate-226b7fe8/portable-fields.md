# Callable fields in the wheel, gem and crate

The [consumer job](https://github.com/seanmorris/lean-bridge/actions/runs/48168701828/job/147840490736)
installed both previously checked [portable package releases](portable-exchange.md).
Python 3.11 and 3.12, Ruby, and Rust ran the [field clients](../../../scripts/fixtures/candidate-portable-fields/)
before and after relocation. Cargo compiled offline using the original vendored dependencies.
No consumer rebuilt Lean.

The clients distinguish a host function stored in a record from a closure
created by Lean. An escaped host callback cannot run, nor can a borrowed
Lean closure after its callback returns. An independently retained closure
can still be called and returned through a callback. All runtimes reported
the same prices as the [managed clients](managed-fields.md), including 0, 1 and 2
when adding to a price just below the UInt32 limit.

The [receipt](portable-fields.json) covers 30 language/route/position cases.
Twelve already had evidence for closures in fields and parameters; the other
18 are new. Extra Python versions and repeated runs are checks, not additional cases.

To replay with verifier dependencies installed, the verifier commit available
and read access to the original uploads:

```sh
node scripts/replay-candidate-managed-fields.mjs verified-portable-fields.json --portable
cmp verified-portable-fields.json docs/evidence/candidate-226b7fe8/portable-fields.json
```
