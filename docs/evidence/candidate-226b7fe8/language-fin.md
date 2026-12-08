# Bounded callback values in Python, Ruby and Rust

The [Lean fixture](../../../tests/fixtures/onboarding/reviewed-callback-fin/ReviewedCallbacks.lean)
passes every member of `Fin 5` into a borrowed application callback. It also
returns two Lean closures: one accepts only numbers below 10, and the other
returns a number below 10. Returning a bounded value **from the application**
would be a different contract. This check does not claim it.

The [producer](../../../scripts/run-candidate-language-fin.mjs) builds the wheel,
gem and crate together from the same source. It repeats the build in a fresh
directory for each author route and compares the compiler model, package
receipt and all three archive digests. The two CPython interpreters install the
same wheel. Tests run after the author directories are gone and again after moving
the installed environments or standalone Rust executables.

Alongside the original public clients, the [Python](../../../tests/fixtures/candidate-fin-consumers/bounds.py),
[Ruby](../../../tests/fixtures/candidate-fin-consumers/bounds.rb) and
[Rust](../../../tests/fixtures/candidate-fin-consumers/bounds.rs) probes exercise
every valid scalar digit, reject 10 and a 201-bit integer, recover, and cross
the upper bound in a record field. The callback must observe 0 through 4 in order.
Only an independently replayed candidate upload can add positions to the ledger.
