# Enforce input rules with dependent types

An interval from 3 to 3 has width zero. An interval from 10 to 3 has its endpoints backward. Subtracting natural numbers in Lean gives zero in both cases, so the library needs another way to tell the caller which one happened.

## Call the package from JavaScript

The example package, `checkedrecords`, accepts an ordinary object with two `bigint` fields. Save this as `interval.mjs` and run it with `node interval.mjs` after installing the local example below.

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

The library author selects `mkInterval` for the input to `width`. The generated adapter calls that constructor with the two endpoints. When the comparison succeeds, `h` supplies the proof and the constructor returns an interval. When it fails, the constructor returns `none` and the adapter rejects the call before `width` runs.

Lean erases the proof during compilation. The comparison still runs. Every function that takes an `Interval` can rely on the ordering without repeating the check. A theorem about what that function computes would be a separate guarantee.

## The constructor keeps both endpoints

A constructor could accept exactly the ordered pairs and return the interval from 0 to 0 every time. Its results would be ordered, but it would lose the caller’s data. The [interactive examples](../verified-data.md) include a separate proof, `mkInterval_preserves`, that a successful call keeps both endpoints.

## Build the example locally

1. Copy the [checked records project](../../tests/fixtures/onboarding/checked-records/CheckedRecords.lean) from `tests/fixtures/onboarding/checked-records/`, including its Lake files.
2. Add the [export configuration for `width`](../lean/existing-package.md#export-a-record-with-proof-fields) as `lean-bridge.exports.json`. It names the constructor to call for this argument.
3. [Build the npm archives](../publish/npm.md) and [install them locally](../javascript-typescript.md#install-a-local-archive-release). Run `interval.mjs` from the consumer directory. All four assertions should pass without printing anything.

The [installed package tests](../../tests/helpers/checked-record-packages.mjs) also check that a rejected call leaves the package ready for the next valid interval.
