# Enforce input rules with dependent types

An interval from 3 to 3 has width zero. An interval from 10 to 3 has its endpoints backward. Subtracting natural numbers in Lean gives zero in both cases, so the library needs another way to tell the caller which one happened.

## Call the package from JavaScript

The example package, `checkedrecords`, accepts an ordinary object with two `bigint` fields. The `n` in `3n` tells JavaScript to use a `bigint`, which can represent large integers exactly. Save this as `interval.mjs` and run it with `node interval.mjs` after installing the local example below.

```js
import assert from "node:assert/strict";
import { width } from "checkedrecords";

assert.equal(width({ lo: 3n, hi: 10n }), 7n);
assert.equal(width({ lo: 3n, hi: 3n }), 0n);
assert.throws(() => width({ lo: 10n, hi: 3n }));
assert.throws(() => width({ lo: 3n, hi: 10n, ordered: true }));
```

The first three objects have the same shape. TypeScript can check the field names and types, but the order depends on the values at runtime. The fourth call fails for a different reason: the package accepts only `lo` and `hi`. A caller cannot supply a Boolean in place of a proof.

## Put the rule in the Lean type

Lean calls the counting numbers and zero `Nat`, short for “natural numbers.” Each endpoint has this type. The third field describes how the two endpoints relate to each other.

```lean
structure Interval where
  lo : Nat
  hi : Nat
  ordered : lo ≤ hi

def mkInterval (lo hi : Nat) : Option Interval :=
  if h : lo ≤ hi then some ⟨lo, hi, h⟩ else none

def width (value : Interval) : Nat := value.hi - value.lo
```

The type of `ordered` depends on the values of the other two fields. For the first call, Lean requires a proof of `3 ≤ 10`. For the second, it requires a proof of `3 ≤ 3`. This is what **dependent type** means here.

A **constructor** is a function that builds a value. The library author chooses `mkInterval` to build the input to `width`. The package calls it with the two endpoints.

Read `Option Interval` as “an interval or nothing.” If the endpoints are in order, `h` is the proof of that comparison. The constructor puts both numbers and the proof together and returns `some` with the new interval. Otherwise it returns `none`, and the package rejects the call before `width` runs.

Lean erases the proof during compilation. The comparison still runs. Every function that takes an `Interval` can rely on the ordering without repeating the check. A theorem about what that function computes would be a separate guarantee.

## The constructor keeps both endpoints

Suppose a teammate changes the success case to return the interval from 0 to 0 every time. The check still rejects reversed endpoints. Would a test with `3n` and `3n` catch the bug?

Both versions return a width of zero for that test. Try `3n` and `10n` instead. The correct answer is seven. The new version returns zero.

Here are four questions you can ask about the code. The [worked Lean example](../../integrations/guarantees/intervals/Intervals.lean) checks each one.

| Question | Correct constructor | Buggy constructor |
| --- | --- | --- |
| Is every interval it returns in order? | Yes | Yes, because 0 ≤ 0. |
| Does it accept every ordered pair and reject every reversed pair? | Yes | Yes, the comparison is unchanged. |
| Does it keep both numbers the caller supplied? | Yes | No. The pair (3, 10) becomes (0, 0). |
| Does `width` measure the interval it receives correctly? | Yes | Yes. It receives the wrong interval. |

The third question is about **fidelity**: does a successful conversion preserve the data? The fourth is about the calculation that follows. A correct calculation can still give the caller the wrong answer if it starts with different data.

Try it yourself: choose **Interval** in the [interactive examples](../verified-data.md). Enter 3 and 10, swap them, then try equal endpoints. Predict which calls return a number and which one fails.

## Build the example locally

1. Copy the [checked records project](../../tests/fixtures/onboarding/checked-records/CheckedRecords.lean) from `tests/fixtures/onboarding/checked-records/`, including its Lake files.
2. Add the [export configuration for `width`](../lean/existing-package.md#export-a-record-with-proof-fields) as `lean-bridge.exports.json`. It names the constructor to call for this argument.
3. [Build the npm archives](../publish/npm.md) and [install them locally](../javascript-typescript.md#install-a-local-archive-release). Run `interval.mjs` from the consumer directory. All four assertions should pass without printing anything.

The [installed package tests](../../tests/helpers/checked-record-packages.mjs) also check that a rejected call leaves the package ready for the next valid interval.
