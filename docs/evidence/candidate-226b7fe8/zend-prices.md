# Callable prices in installed PHP-Wasm

The [hosted job](https://github.com/seanmorris/lean-bridge/actions/runs/48170642416/job/147847353664)
built the ordinary Lean project and its independently reviewed binding twice each.
In Node and Chromium, the clients used embedded or Composer autoloading with
startup or lazy loading. Each combination called the installed PHP packages.

The [boundary client](../../../scripts/fixtures/candidate-zend-fields/fields.php)
calls a PHP function stored in a record, rejects expired callables, and calls a
retained Lean closure after the borrowed view expires. Its three price rows
match the [installed Java client](managed-fields.md), including wraparound to
0, 1 and 2. The test observer checks that the live identity count returns to
its baseline; the price calls themselves go through the public API.

The [replayed receipt](zend-prices.json) adds eight positions on each author
route. It covers host callbacks returned by a function, stored in a field,
passed into another callback, or returned from another callback. It also
covers Lean closures in fields, as function parameters, and as parameters
and results of callbacks. Engines, loading modes and repeated builds add no
extra matrix credit.

To independently verify the two uploads, use verifier dependencies, a clean
candidate checkout at `226b7fe8`, and GitHub Actions artifact read access:

```sh
node scripts/replay-candidate-zend-prices.mjs "$candidate_checkout" verified-zend-prices.json
cmp verified-zend-prices.json docs/evidence/candidate-226b7fe8/zend-prices.json
```
