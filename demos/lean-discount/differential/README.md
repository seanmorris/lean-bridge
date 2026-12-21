# Find a misplaced penny

Two items cost one cent each. A one-cent coupon goes to the earlier item under the [version 1 rule](../README.md#the-version-1-rule). Rounding the cumulative share down gives the penny to the later item instead. Both receipts balance. A return of the first item exposes the difference.

## Test an existing implementation

Copy this directory to a fresh consumer project. Use Node.js 22 and set `feed` to the absolute path of the verified discount npm handoff. The two archives are development dependencies. Keep them available at the same relative paths for subsequent offline installs.

```sh
npm install --offline --ignore-scripts --save-dev --no-audit --no-fund \
  "$feed"/lean-bridge-runtime-*.tgz "$feed"/@lean-gallery-discount-1.0.0.tgz
npm test
node run.mjs replay penny.json
```

[host.mjs](host.mjs) uses cumulative eligible prices, rounds the cumulative discount up, and stops dividing when the coupon runs out. Lean rounds the **remaining** coupon down. Replace the host function with an adapter for your application to test its choices. Keep the order and result shapes intact.

In CI, restore both archives alongside your lockfile, then run:

```sh
npm ci --offline --ignore-scripts --no-audit --no-fund
ORDER_SEED=246471 npm test
```

The test compares 512 orders. It includes all-ineligible carts, free items, equal weights, full discounts, large integers, and invalid orders. Each call receives a separate copy. The comparison preserves item order, IDs, currency, quantities, discounts, paid amounts, and exact rejection codes. Object key order does not matter. Inputs use the generated types, including unsigned 32-bit IDs and nonnegative bigint amounts. JSON stores bigint fields as decimal strings **after** comparison.

## Reproduce a failure

Run `node run.mjs inject` to try the faulty rounding rule. Like a real disagreement, it exits with status 1. Save `mismatch.json` as a CI artifact along with the revision and lockfile. The runner refuses to overwrite a previous artifact. To use another path, run `node run.mjs inject other.json`.

The [shrinker](compare.mjs) tries a smaller coupon, removes lines, and reduces quantities and prices while preserving the disagreement and each side's rejection code or success. It stops when no single reduction works. Seed 246471 starts with ten lines and ends with the [two-item case](penny.json).

Run `node run.mjs replay mismatch.json` with the same dependencies. Replay skips generation and checks that both recorded outputs recur. The saved injection flag selects the same rounding rule. A successful replay confirms a disagreement, not which business policy the shop wants.

[Discount.allocation_exact](../Proof.lean) proves the Lean split and conservation properties for accepted orders. Agreement on a finite sample does not prove the JavaScript calculation equivalent.

## Compare costs

Run `node run.mjs bench` in a fresh process. One local run on Node 22.24.0 took 544 ms to import the installed reference and 8.49 ms for its first call. On the same ten-line order, the host took 7.53 µs per call and the reference took 297 µs including the generated boundary. These are medians of 31 alternating batches of 100 calls after warmup. The benchmark checks whole results outside the timer.

The [prepared archives](../installed.json) add 108,131 bytes for the component and 1,676,916 bytes for the runtime on a cold CI install. A project with that exact runtime already cached needs only the component. These are compressed package sizes, not memory use.

Use `npm ci --omit=dev` in a separate production build directory. Check `npm ls --omit=dev` and `npm pack --dry-run`. The archive contains host code, package metadata, and this README, with no Lean runtime, tests, or replay data. The reference adds zero production download bytes in this setup.
