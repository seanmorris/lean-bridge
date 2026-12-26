# Generated package API

An application imports functions from the prepared package by its package name. Initialization happens during module loading; the generated pure functions are synchronous afterward. Start with [JavaScript and TypeScript](../javascript-typescript.md) for installation, browser assets, React, and workers.

This reference runs the package declaration generator against compiler-captured fixture APIs. CI compares those captures with fresh builds, and reference generation checks the source hashes. Each Lean package defines its own exports.

## The author tutorial package

The [tutorial source](../../tests/fixtures/documentation/lean-author/OnboardingSmall.lean) becomes this declaration file:

```ts
// Generated from Binding IR SHA-256 22b822f7bea9f00184ce9bcf704146837d08d801a7107b3b344104e99b9cebae.
/**
 * Add two natural numbers.
 *
 * Related theorems (references only): OnboardingSmall.add_commutative
 * @param left Nonnegative integer.
 * @param right Nonnegative integer.
 * @returns Nonnegative integer.
 * @throws If an argument fails a boundary check.
 */
export declare function add(left: bigint, right: bigint): bigint;

/**
 * Return whether a copied UTF-8 string is empty.
 * @param value string.
 * @returns bool.
 * @throws If an argument fails a boundary check.
 */
export declare function isEmpty(value: string): boolean;

declare const bindings: Readonly<{
  readonly add: typeof add;
  readonly isEmpty: typeof isEmpty;
}>;
export default bindings;
```

After receiving the tutorial's prepared release:

```js
import { add, isEmpty } from 'onboarding-small';

console.log(add(40n, 2n)); // 42n
console.log(isEmpty('')); // true
```

The package exports the functions, not its commutativity theorem. [Proofs and assurance](../lean/proofs-and-assurance.md) explains how the theorem is recorded and checked.

## Primitive call coverage

The [scalar fixture](../../tests/fixtures/onboarding/scalars/OnboardingScalars.lean) covers zero-argument functions, all supported primitive types, and a mixed four-argument function. Its generated declarations are:

```ts
// Generated from Binding IR SHA-256 e77d25217cae198e0cf2691442608a60cf2c6ece90af356c6eb6ded7e896f416.
/**
 * Add arbitrary-precision natural numbers.
 * @param left Nonnegative integer.
 * @param right Nonnegative integer.
 * @returns Nonnegative integer.
 * @throws If an argument fails a boundary check.
 */
export declare function add(left: bigint, right: bigint): bigint;

/**
 * A zero-argument function.
 */
export declare function answer(): bigint;

/**
 * Preserve a boolean.
 * @param value bool.
 * @returns bool.
 * @throws If an argument fails a boundary check.
 */
export declare function boolean(value: boolean): boolean;

/**
 * Copy a byte array.
 * @param value bytes.
 * @returns bytes.
 * @throws If an argument fails a boundary check.
 */
export declare function bytes(value: Uint8Array): Uint8Array;

/**
 * Preserve one Unicode scalar value.
 * @param value char.
 * @returns char.
 * @throws If an argument fails a boundary check.
 */
export declare function character(value: string): string;

/**
 * Preserve an IEEE single-precision value.
 * @param value float32.
 * @returns float32.
 * @throws If an argument fails a boundary check.
 */
export declare function f32(value: number): number;

/**
 * Preserve an IEEE double-precision value.
 * @param value float64.
 * @returns float64.
 * @throws If an argument fails a boundary check.
 */
export declare function f64(value: number): number;

/**
 * Preserve Int16.
 * @param value int16.
 * @returns int16.
 * @throws If an argument fails a boundary check.
 */
export declare function i16(value: number): number;

/**
 * Preserve Int32.
 * @param value int32.
 * @returns int32.
 * @throws If an argument fails a boundary check.
 */
export declare function i32(value: number): number;

/**
 * Preserve Int64.
 * @param value int64.
 * @returns int64.
 * @throws If an argument fails a boundary check.
 */
export declare function i64(value: bigint): bigint;

/**
 * Preserve Int8.
 * @param value int8.
 * @returns int8.
 * @throws If an argument fails a boundary check.
 */
export declare function i8(value: number): number;

/**
 * Preserve arbitrary-precision signed integers.
 * @param value int.
 * @returns int.
 * @throws If an argument fails a boundary check.
 */
export declare function integer(value: bigint): bigint;

/**
 * Preserve the compiled target's signed word.
 * @param value isize.
 * @returns isize.
 * @throws If an argument fails a boundary check.
 */
export declare function isize(value: number): number;

/**
 * Exercise mixed types and more than two arguments.
 * @param enabled bool.
 * @param count uint32.
 * @param label string.
 * @param value Nonnegative integer.
 * @returns Nonnegative integer.
 * @throws If an argument fails a boundary check.
 */
export declare function mixed(enabled: boolean, count: number, label: string, value: bigint): bigint;

/**
 * Negate arbitrary-precision integers.
 * @param value int.
 * @returns int.
 * @throws If an argument fails a boundary check.
 */
export declare function negate(value: bigint): bigint;

/**
 * Preserve Unicode text, including embedded NUL.
 * @param value string.
 * @returns string.
 * @throws If an argument fails a boundary check.
 */
export declare function text(value: string): string;

/**
 * Preserve UInt16.
 * @param value uint16.
 * @returns uint16.
 * @throws If an argument fails a boundary check.
 */
export declare function u16(value: number): number;

/**
 * Preserve UInt32.
 * @param value uint32.
 * @returns uint32.
 * @throws If an argument fails a boundary check.
 */
export declare function u32(value: number): number;

/**
 * Preserve UInt64.
 * @param value uint64.
 * @returns uint64.
 * @throws If an argument fails a boundary check.
 */
export declare function u64(value: bigint): bigint;

/**
 * Preserve UInt8.
 * @param value uint8.
 * @returns uint8.
 * @throws If an argument fails a boundary check.
 */
export declare function u8(value: number): number;

/**
 * Preserve unit.
 * @param value unit.
 * @returns unit.
 * @throws If an argument fails a boundary check.
 */
export declare function unit(value: void): void;

/**
 * Preserve the compiled target's unsigned word.
 * @param value usize.
 * @returns usize.
 * @throws If an argument fails a boundary check.
 */
export declare function usize(value: number): number;

declare const bindings: Readonly<{
  readonly add: typeof add;
  readonly answer: typeof answer;
  readonly boolean: typeof boolean;
  readonly bytes: typeof bytes;
  readonly character: typeof character;
  readonly f32: typeof f32;
  readonly f64: typeof f64;
  readonly i16: typeof i16;
  readonly i32: typeof i32;
  readonly i64: typeof i64;
  readonly i8: typeof i8;
  readonly integer: typeof integer;
  readonly isize: typeof isize;
  readonly mixed: typeof mixed;
  readonly negate: typeof negate;
  readonly text: typeof text;
  readonly u16: typeof u16;
  readonly u32: typeof u32;
  readonly u64: typeof u64;
  readonly u8: typeof u8;
  readonly unit: typeof unit;
  readonly usize: typeof usize;
}>;
export default bindings;
```

These are ordinary-project npm signatures. Reviewed resource and callback APIs use other package profiles. Use the declarations shipped with your specific release as its callable contract.

## Values, errors, and cleanup

Pass `bigint` for `Nat`, `Int`, `UInt64`, and `Int64`. The API does not coerce a JavaScript `number` into an integer of a different type. Fixed-width values are range checked. [Types and values](types.md) lists the exact projections and copy limits.

A module import can reject if an artifact cannot load, its integrity check fails, or the runtime cannot link it. A synchronous function can throw for an invalid argument or a failed compiled call. Separate those two error locations in application code.

These pure scalar calls return owned host values and release their temporary native allocations before returning. There is no public runtime handle to initialize or dispose. APIs that return resources or prepared demo solvers have explicit ownership rules; see [Ownership and cleanup](../concepts/ownership.md).

## Sources and verification

The [JavaScript generator](../../src/backends/javascript/generate.mjs) owns the declarations. The [component packager](../../src/release/component-npm-package.mjs) supplies the runtime dependency and artifacts. Documentation tests regenerate both declaration files; installed-package acceptance checks their compiled calls, including large integers. Contributors follow [reference generation](../../site/README.md#content-and-ownership) to update the page.

Next, [combine packages](../concepts/shared-runtime.md) or choose an [algorithm's separate local adapter](algorithms.md).
