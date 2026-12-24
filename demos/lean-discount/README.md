# Discounts and partial refunds

A $10 coupon split three ways leaves a cent after rounding. On three $10 items, the first line gets $3.34 off, and the other two get $3.33 each. The customer paid $6.66 for the first item, so returning it refunds $6.66.

## The version 1 rule

An order has one currency, an order-level discount, and up to 1,024 lines. Supply three uppercase ASCII letters for the currency and use its integer minor units throughout. The package does not convert currencies or look up their decimal places. Sort lines by strictly increasing unsigned 32-bit item ID. A unit price can range from zero to 10³⁰, and a quantity from one to 10¹².

Only eligible lines share the coupon. A coupon larger than their total is an error. For each line, multiply the coupon by the eligible price still to come and divide by the eligible total, rounding down. The decrease in that balance is the line’s share. The balance ends at zero. When nothing is eligible, only a zero coupon succeeds.

For returns, divide the line’s paid amount in proportion to the cumulative quantity returned, rounding down. The customer receives the increase over the amount already refunded. In the mixed cart, two notebooks cost $18.49 after the discount. The first return credits $9.24, a retry credits nothing, and the second return credits $9.25.

## Use the prepared packages

The [JavaScript example](example.mjs) imports `@lean-bridge/discount`. In PHP, install `lean-bridge/discount` and use the `LeanDiscount` namespace. In Python, install the `lean-bridge-discount` wheel and import `lean_discount`.

Use the local archives from the same verified release. For JavaScript, set `feed` to the absolute path of the npm directory containing both tarballs:

```sh
npm install --prefix . --offline --ignore-scripts --no-audit --no-fund \
  "$feed"/lean-bridge-runtime-*.tgz "$feed"/@lean-bridge-discount-1.0.0.tgz
node example.mjs
```

Copy [example.mjs](example.mjs) into the installation directory first. The package uses `bigint` for quantities and money. The [PHP consumer](consumer.php) uses Brick Math integers, and the [Python consumer](consumer.py) uses ordinary integers.

- `allocateDiscount(order)` returns the discount and net amount for each line.
- `validateAllocation(order, allocation)` checks an externally supplied result against the full order, including the currency, line IDs, quantities, rounding, and paid amounts.
- `calculateRefund(order, allocation, request)` checks the allocation and computes the new credit. A request names an item ID, the previous return count, and the target cumulative count.
- For a batch, `prepare` validates once. Pass the resulting checkout to `refundPrepared` and release the handle afterward. The checkout is immutable. It does not record payments.

## Check an existing checkout in CI

The [differential test](differential/README.md) installs the Lean package only for development. It compares a JavaScript checkout with Lean on generated orders and reduces a disagreement to a small JSON file. The example catches a rounding bug that leaves the total correct but changes which item receives a penny.

## Keep the order on the server

The browser previews the calculation. The [SQLite example](checkout.py) reads the order and prior return count from the server’s own records. It saves the updated count and credit together. An identical request ID and payload adds no credit. Reusing the ID with a different payload fails. A new ID with an old count also adds nothing.

The [proofs](Proof.lean) cover the split, validation, and cumulative credit for accepted requests with correctly carried counts. They do not authenticate a return or commit a database transaction. The example records credits locally. It does not send a payment.

## Reproduce the checks

Run `bash demos/lean-discount/build.sh --proof-only` with the pinned toolchain, then `node --test demos/lean-discount/test.mjs`. The [test vectors](vectors.json) encode exact integers as decimal strings. Each return specifies the item ID, target quantity, new credit, and cumulative credit, or an expected error instead of the last two fields.

The [installed-package check](check-installed.mjs) takes two build directories containing identical `source/` inputs and their respective `release/` directories. It verifies both package receipts, installs from local files, runs all three consumers, and records the source, theorem, build, and execution identities in `installed.json`. Use Linux x86-64 with glibc 2.38 or later, Node.js 22, npm, Python 3.11 or later, pip, Composer, PHP CLI with FFI, and unzip.

To rebuild both sets and run that check from the repository root, follow the [gallery setup](../packages.md), install the [native author prerequisites](../../docs/publish/c.md#build-an-ordinary-lean-project) including `m4`, and run:

```sh
node demos/lean-discount/build-installed.mjs
```

The script prints both build paths. To repeat only the install tests, pass those paths in order to `node demos/lean-discount/check-installed.mjs`. Compare the results with the [recorded local run](installed.json), which used glibc 2.39. Nothing is uploaded.
