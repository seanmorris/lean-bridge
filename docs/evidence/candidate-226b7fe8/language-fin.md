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

The [hosted job](https://github.com/seanmorris/lean-bridge/actions/runs/48127071511/job/147692853487)
passed. The [replayed receipt](language-fin.json) covers 12 cases: a bounded
callback argument and a bounded record field on each host and authoring route.
The second Python interpreter checks compatibility; it does not add matrix cases.

That first receipt does not qualify six callback-result cases. Lean produced the values that the
installed clients received from `counter`. In the other direction, the
[canonical build check](language-fin-refusal.json) added `ReviewedCallbacks.three`,
whose argument has type `Fin 3 → Fin 3`. On both routes the candidate compiler
refused it: a failed host reply must leave a valid Lean value, and a bare
`Fin` has no unbounded fallback. No package was emitted. This refusal is not
one of the 34 expected proof refusals and does not count as installed evidence.
Replies inside an `Option` have a possible fallback (`none`) and need their
own installed tests, recorded below.

The [optional-reply compiler check](language-fin-option-preflight.json) passed
on both authoring routes using the unmodified `FinReplies.lean`. The [downstream
clients](../../../tests/fixtures/candidate-option-fin-consumers) check `none`,
valid and invalid `some` values, and a later callback that must not run after
an invalid reply. They exercise `Fin 0`, `Fin 5` and a bound wider than 64
bits. Passing the compiler check alone adds no installed cases.

The [hosted optional-reply clients](https://github.com/seanmorris/lean-bridge/actions/runs/48131166510/job/147707398285)
passed on both authoring routes. The [independent replay](option-fin.json)
ties each observation to a wheel, gem or crate from that job. Each client
rejected six invalid replies, recovered six times, and verified that Lean
did not call the continuation after a bad reply. Together the two receipts
qualify six callback-result positions. They do not change the compiler's
refusal of a bare bounded reply.

To verify the original uploads and reproduce the separate compiler control,
use a clean checkout of the pinned candidate and new output paths:

```sh
node scripts/replay-candidate-language-fin.mjs "$CANDIDATE_CHECKOUT" build/fin-replay.json
node scripts/replay-candidate-language-fin.mjs "$CANDIDATE_CHECKOUT" build/fin-option-replay.json option-fin
LEAN_BRIDGE_LEAN_PREFIX="$(lean --print-prefix)" node scripts/check-candidate-language-fin-refusal.mjs "$CANDIDATE_CHECKOUT" build/fin-refusal.json
```

### Direct scalar bounds on WIT/WASI

The [Wasmtime job](https://github.com/seanmorris/lean-bridge/actions/runs/48233867431/job/148064057290) built both `nativefin` authoring routes twice. The original caller made 2,027 checks, including 1,013 rejected calls. A second caller checked 14 boundary results, including the largest value below 2⁷⁰. Both callers ran from the installed files and again after their deployment directory moved.

The [independent receipt](wit-direct-fin.json) compares the shipped WIT declarations with the actual WebAssembly component, and the six loaded shared libraries with the exact package files. This covers the parameter and result positions on each authoring route: four WIT/WASI cases. To replay the original uploads, point `LEAN_BRIDGE_WASM_TOOLS` at the pinned wasm-tools 1.245.1 binary and run:

```sh
node scripts/replay-candidate-wit-direct-fin.mjs 48233867431 148064057290 build/wit-fin-replay.json
```

### Direct scalar bounds on PHP-Wasm

The [PHP-Wasm job](https://github.com/seanmorris/lean-bridge/actions/runs/48236108086/job/148071486548) built and installed each author route twice. In each build the original PHP caller made 2,028 checks and a separate caller checked 14 boundary results. Both ran in Node with Composer, Node with the embedded autoloader, and Chromium with the bundled application. Each installation exercised weak and strict PHP types with startup and lazy library loading.

The [replay receipt](zend-direct-fin.json) connects the actual wasm32 libraries and downloads to the three distributed packages, Composer and npm lockfiles, and the original caller observations. These are four cases: parameter and result on the ordinary and reviewed author routes. Replay the original uploads with:

```sh
node scripts/replay-candidate-zend-direct-fin.mjs 48236108086 148071486548 build/zend-fin-replay.json
```
