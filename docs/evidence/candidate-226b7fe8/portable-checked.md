# Checked callbacks in Python, Ruby and Rust

The [installed release job](https://github.com/seanmorris/lean-bridge/actions/runs/48173538286/job/147857439851)
built each author route twice. The wheel, gem and crate were installed without
Lean. CPython 3.11 and 3.12, MRI 3.3 and Rust 1.90 ran the public clients before
and after relocation. Replay verified the wheel records and any conditional
dependency, gem contents, and every checksum in Cargo's offline dependency set.

The [record receipt](portable-callback-checked-record.json) covers callback
parameters and results carrying a closed interval. The clients returned an
interval wider than 128 bits, rejected reversed endpoints, and recovered on
equal endpoints. Python inspected the data-class fields, Ruby inspected the
instance variables, and Rust used an exhaustive record pattern. All observed
only `lo` and `hi`. The installed model points to the Lean source declaring the
third field, `ordered : lo ≤ hi`. That establishes proof erasure at those two
callback positions, not a standalone proof return.

The [subtype receipt](portable-callback-subtype.json) covers a positive
natural number at the same two positions. Zero as a fallback is rejected
before the callback runs; zero returned by the callback is rejected after
entry. The same API then accepts one. The [clients](../../../scripts/fixtures/candidate-checked-callbacks/)
also check an exact value larger than a machine integer.

This adds 36 cases: 12 each for checked records, erased proofs and subtypes.
Repeated builds and additional Python versions provide checks, not extra cases.

The [direct result replay](portable-subtype-result.json) adds **four separate cases**.
The ordinary and reviewed releases of both the gem and the crate expose
`callHost : (Positive → Positive) → Positive`. Their installed callers observe the
export's return value, not just the value passed to the callback: they compare
the result with `2^130 + 7`, reject zero as a recovery value and as a callback
reply, then observe a successful return of one. The same checks pass after
relocation. The function's argument is a callback, so this does not qualify
a direct subtype parameter. Python's direct result was already covered.

To replay, use a clean candidate checkout at `226b7fe8`, the verifier's locked
dependencies, and Actions artifact read access. The outputs must be new files.

```sh
for suite in callback-checked-record callback-subtype; do
  node scripts/restore-candidate-callback-review.mjs "$suite" "$suite.review.json"
  node scripts/replay-candidate-portable-checked.mjs "$candidate_checkout" "$suite" \
    "$suite.review.json" "$suite.receipt.json"
  cmp "$suite.receipt.json" "docs/evidence/candidate-226b7fe8/portable-$suite.json"
done
node scripts/replay-candidate-portable-subtype-result.mjs callback-subtype.review.json direct-result.json
cmp direct-result.json docs/evidence/candidate-226b7fe8/portable-subtype-result.json
```
