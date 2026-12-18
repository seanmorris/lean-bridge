# Finite Lean specializations in an installed npm package

The [Lean project](../../../tests/fixtures/onboarding/native-specializations/Specialized.lean)
exports concrete versions of polymorphic functions. A consumer calls
`echoNat(large)` or `echoText("λ")` without passing the Lean type. The
`chooseWord(false, 9)` call distinguishes an actual Lean typeclass selection
from a host default: this project's `Inhabited UInt32` returns **37**.
Neither an open generic function nor a dictionary is part of the public API.

The [producer](../../../scripts/run-candidate-direct-signature.mjs) builds
the source-selected and independently reviewed versions twice, checks the
actual applications recorded by Lean, and retains both component/runtime npm
archive pairs per route. The [JavaScript](../../../tests/fixtures/candidate-npm-consumers/specialized-node.mjs)
and [strict TypeScript](../../../tests/fixtures/candidate-npm-consumers/specialized.ts)
clients test concrete values, invalid inputs and recovery. The [browser client](../../../tests/fixtures/specialization-consumers/javascript.mjs)
checks the same non-default instance on a page, in React and in a worker.

The three signature positions (generic, implicit and instance) on five hosts
and two routes account for 30 accepted cases in the [replayed receipt](npm-specializations.json). Repeated builds, overloads and
browser engines do not increase that count. A successful compilation, or a
report for a previous release, does not establish installed candidate coverage.

The [candidate job](https://github.com/seanmorris/lean-bridge/actions/runs/48114118021/job/147646758912)
passed. To replay its original upload again, use the verifier checkout with the
locked TypeScript dependency and a clean checkout of the candidate:

```sh
node scripts/replay-candidate-npm-specializations.mjs "$CANDIDATE_CHECKOUT" 48114118021 build/npm-specializations-replay.json
```

The [C and C++ check](native-specializations.md) uses the same Lean source but
separate native releases, installed headers, shared libraries and host programs.
An npm receipt does not count for either native language.
