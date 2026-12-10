# A PHP object survives a round trip through a Lean record

The standalone PHP-Wasm Workshop package takes a record with two application-owned PHP objects. Lean swaps the fields. After the input record and Workshop binding close, PHP receives the very same objects, not copies: the independently installed Sidekick package changes one, and the change is visible on the original variable. The [PHP application](../../../tests/fixtures/candidate-zend-gauge/consumer.php) also checks aliased fields, bytes containing NUL, a 131-bit natural number, and rejection of a wrong field type before any host method runs. A valid call succeeds immediately after that rejection.

Both the ordinary Lean source and the independently reviewed interface use the frozen candidate `226b7fe8`. The [review input](../../../tests/fixtures/candidate-zend-gauge/workshop.binding-ir.json) is the unmodified `package/metadata/review.binding-ir.json` member of the November Workshop npm archive. Its SHA-256 is `e7771be351d4f09f81484714736e95e2c8c1f62b0dd41afb8f6c5e69b1bb82bb`; the [original receipt](https://github.com/seanmorris/lean-bridge/blob/226b7fe8db2bfef130b0587bcfabd9b218e1f759/docs/evidence/php-wasm-host-record-20261126/reviewed.json) pins the archive digest. The reviewed build does not take its interface from the ordinary build.

The [verifier](../../../scripts/build-candidate-zend-gauge.mjs) builds ordinary Workshop, reviewed Workshop, and Sidekick twice, in independent directories. Each application asks npm for Workshop and Sidekick by name; npm resolves their one shared runtime. Composer installs the corresponding PHP APIs. After both feeds are removed and the application moves, Node and non-isolated Chromium each run the embedded and Composer loaders. The verifier compares receipts, archive digests, installed bytes and all four public observations on each route between builds.

The [local comparison](zend-gauge-local.json) records both sets of hashes. The receipts for ordinary Workshop, reviewed Workshop and Sidekick, respectively, are:

```text
cdbfcb75935188aeeee4d7e6ebcd622b46af37f5a08029910de01e761ee6673f
2d0670db7485e427af5e4fcf9734868746ee8798e81f8518b37cc4101c326997
5536ff54d33785d74978688350f1ba1d9eccc3fb7d294560813bd1cef30ce240
```

The local result covers the standalone Zend record-field case, not the threaded worker or the separate synchronous iterator implementation. The two `php-wasm/host-object/*/field` matrix cells still require a verified hosted artifact. The [dedicated CI job](../../../.github/workflows/candidate-zend-gauge.yml) retains both complete sets of archives, client reports, tool versions and the interpreter lock for replay.
