# PHP-Wasm refinement CI audit, 21 October 2026

This audit maps every PHP-Wasm refinement combination admitted under the
PHP-Wasm Fin boundary work to the recurring hosted workflow that requires it,
and records the one hosted failure observed since the previous audit. It was
produced from the committed workflows and the GitHub Actions API at revision
`4b5ff6743e18a7f8ebbff68741fd13f63c357eec`; no local build or test run
contributed evidence.

## Required recurring workflows

| admitted combination | workflow and job | step | enforcement | retained artifacts |
|---|---|---|---|---|
| Plain copied values on wasm32: Node (embedded and Composer autoloading) and Chromium (bundled), startup and lazy loading, weak and strict callers | `.github/workflows/consumer-matrix.yml`, job `php-wasm-corpus`, matrix profile `values` | `type_corpus_php_wasm` | `Enforce PHP-Wasm corpus` exits 1 when the step outcome is not `success` | `type-corpus-php-wasm-values-<sha>`, `owned-wasm32-<sha>`, `php-wasm-corpus-bootstrap-values-<sha>`, all uploaded `if: always()` |
| Nominal `Fin` and `Subtype` parameters, results and copied fields on both author routes | `consumer-matrix.yml`, job `php-wasm-corpus`, matrix profile `refinements` | `refinements_php_wasm`: `tests/php-wasm-fin.test.mjs`, reviewed `Fin`, direct `Fin` with `scripts/check-php-wasm-direct-fin-reports.mjs`, `tests/helpers/php-wasm-subtype-tests.mjs` with `scripts/check-php-wasm-subtype-reports.mjs` (both source routes, 24 executions, 2024 checks each), the Subtype entry probes with `scripts/check-php-wasm-subtype-entry-reports.mjs`, `scripts/run-structural-subtype-ci.sh php-wasm` and `tests/php-wasm-generic-records.test.mjs` | the same `exit 1` gate | `type-corpus-php-wasm-refinements-<sha>` and `php-wasm-corpus-bootstrap-refinements-<sha>`, uploaded `if: always()` with `if-no-files-found: error` |
| Checked records in copied graphs: top-level, nested, recursive, inherited and closed value-index records, plus nominal, primitive-base and recursive Subtypes | one standalone workflow each: `checked-record-php-wasm.yml`, `nested-checked-record-php-wasm.yml`, `recursive-checked-record-php-wasm.yml`, `inherited-checked-record-php-wasm.yml`, `checked-record-value-index-php-wasm.yml`, `nominal-subtype-php-wasm.yml`, `nominal-primitive-subtype-php-wasm.yml`, `recursive-subtype-php-wasm.yml`; every one triggers on `push`, `pull_request` and `workflow_dispatch` | each lane's own four-route acceptance step | each lane's own `exit 1` gate | each lane's own `if: always()` upload |

`tests/helpers/php-wasm-subtype-ci.mjs` pins the refinement job's shape: the
Subtype invocation appears exactly twice, the enforcement step runs `exit 1`,
the upload step runs unconditionally with `if-no-files-found: error`, and the
job records its consumer through `consumer-ci.mjs record --consumer php-wasm`.

## Hosted results at the audit

- All eight standalone PHP-Wasm lanes succeeded on their latest completed runs
  (revisions `4b5ff67`, `9ee8b62`, `c95b9ca`, `dd2ee7a` and `fc1a0c8`).
- The latest completed `consumer-matrix.yml` run is 39218276417 at
  `37aa16e` (19 October 2026). `PHP-Wasm corpus (values)`, `PHP-Wasm`,
  `PHP-Wasm receiver packages`, `PHP-Wasm callback-result packages` and
  `PHP-Wasm mixed-profile release` succeeded. `PHP-Wasm corpus (refinements)`
  failed, and `Combine PHP-Wasm acceptance observations` failed only because
  it depends on that job.

## The refinements failure is a repaired history-hub regression, not a PHP-Wasm failure

Job 117974042644 ran 126 tests. All 115 functional PHP-Wasm checks passed: the
`Fin`, reviewed `Fin`, direct `Fin`, Subtype, Subtype entry probe, structural
Subtype and generic-record steps all produced their reports. The 11 failures
(`not ok` 1, 3, 4, 6, 9, 13, 20, 26, 33, 37 and 49) are source-history readers
that could not reverse `tests/helpers/fin-refinement-source-history.mjs` past
digest `1825f34e…`: the PHP-Wasm `Fin` admission, archive, reviewed
integration, reviewed archive, promotion and direct-integration readers, and
the Subtype integration, acceptance, entry-probe, installed-probe and installed
entry CI readers. The cause was a history hub that applied a newer layer after
an older one; it was repaired in `4d813e8` and does not touch PHP-Wasm
behaviour. No functional PHP-Wasm refinement check has failed on hosted CI
since the retained diagnostics of 12 October 2026.

Every `consumer-matrix.yml` run after `37aa16e` was cancelled by the
`consumer-contract-<ref>` concurrency group when the next commit was pushed;
the 37aa16e run took 7 hours and 18 minutes. A final-revision hosted success
therefore needs a push pause of at least that length.

## Combinations that remain open

Every unreviewed `php-wasm` cell in `docs/type-surface.v1.json` belongs to an
open task rather than to this audit: callback and closure positions of checked
records, `Fin` and `Subtype` (checked PHP-Wasm callback and closure
boundaries); resource parameters, results and fields (checked refinements in
PHP-Wasm owned values); dependent and generic signatures (dependent and indexed
checked records in PHP-Wasm); and proof positions (zero-payload and dependent
checked records). Constructor and dispatch measurement for those combinations
starts once each is admitted.

## Unreproduced failure retention

The strict recursive callback-reply failure at `d2d8192` (job 114716526220)
remains unreproduced. Child-process exits now retain their status and signal,
and failed generated probe directories are uploaded even when the job fails;
see [PHP-Wasm failure diagnostics](php-wasm-failure-diagnostics-20261012.md).
