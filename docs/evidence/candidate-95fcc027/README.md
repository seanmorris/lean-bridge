# Exact-archive gap ledger: PR #11, `95fcc027`

This is the #1224 release checklist for [one candidate](https://github.com/seanmorris/lean-bridge/commit/95fcc027f5b7941499d9330eaa47421b88a88175), not the public support table. The 49 shapes, 17 host profiles, two author routes and applicable positions come from that commit's `docs/type-surface.v1.json` (Git blob `9d53f1ca9575d4c2b518f2d8ed9e8762df976538`). It has 6,732 required cells and no exclusions. The verifier checkout has a different inventory blob: never substitute its working copy.

| Family | Required | Historical installed stage passed | Candidate receipt covers a specific use | No matching candidate receipt |
| --- | ---: | ---: | ---: | ---: |
| Primitive | 3,230 | 3,230 | 0 | 3,230 |
| Collection | 1,530 | 1,530 | 0 | 1,530 |
| Checked value | 680 | 680 | 180 | 500 |
| Generic | 170 | 170 | 0 | 170 |
| Identity and ownership | 680 | 74 | 0 | 680 |
| Proof erasure | 204 | 204 | 0 | 204 |
| Effect | 102 | 0 | 0 | 102 |
| Delivery | 136 | 0 | 0 | 136 |
| **Total** | **6,732** | **5,888** | **180** | **6,552** |

A cell can have several separate use cases. The 180 are **partial, scoped matches**, not complete type-support claims; 6,552 is not a failing-test count or a number of jobs to schedule. The source inventory has 844 installed stages not marked passed. Existing [family reviews and their limits](../type-inventory-reconciliation-20261128.md) remain relevant to those gaps.

## Inspect the gap list

From the verifier checkout, with the candidate Git object available:

```sh
npm run --silent candidate:gaps
npm run --silent candidate:gaps -- --gaps java
npm run --silent candidate:gaps -- --rows node-typescript
```

The last two commands emit JSON Lines, one record per profile / shape / author route / position. `--gaps` lists required cells with no candidate slice. Use `--rows` when auditing a partially matched cell: each row lists the original installed-stage evidence IDs, the candidate slices that actually match, and their VO comments. Do not schedule one job per ID: different historical records can describe overlapping cases. Before claiming a row complete, match its public valid, rejected, and boundary cases (or its proof-erasure contract) to the exact installed caller. A result-only API, for instance, is not evidence that a constructor rejects an invalid input.

## What the candidate ZIPs establish

- **Owned checked records:** 11 verified lanes cover the tested forms on both author routes and five positions across 17 profiles (170 cells). The [ledger](ledger.json) pins original acceptance or independent-build comparison receipts to their VO hashes. Each receipt states its own build and host scope.
- **Owned Subtype fields:** the [same npm upload](https://github.com/seanmorris/lean-bridge/actions/runs/46205751945) also contains original component/runtime archives and installed logs for an acyclic owned Bundle with a checked Nat field. The [independent replay](javascript-owned-subtype.json) verified both author routes, the original 12-test TAP and 12 browser executions per route. Its five profiles add 10 field cells, not standalone primitive, callback or recursive coverage. To reproduce: `node scripts/replay-candidate-owned-subtype-npm.mjs ORIGINAL_ZIP NEW_RECEIPT.json`.
- The same ZIP contains borrow/transfer reports and logs without separate matching release archives for those packages. They are leads, not additional exact-archive receipts. The other ten lane ZIPs retain their lane-specific owned checked-record outputs.

## Next missing case and stop condition

The Node nominal primitive-base Subtype fixture exercises 19 bases in full and result-only packages, with ordinary and reviewed sources. Its npm job builds each package twice, compares release bytes, installs offline and executes after relocation. It tests a different use case from an owned Nat field. No earlier run of that producer existed on this candidate.

The [first candidate run](https://github.com/seanmorris/lean-bridge/actions/runs/47791672975/job/146535178703) stopped **before compilation**. The component engine's Nix source list omits four imported modules. No archive was uploaded and no Subtype case was executed. [The isolated repair](https://github.com/seanmorris/lean-bridge/commit/226b7fe8db2bfef130b0587bcfabd9b218e1f759) passes the formerly failing engine checks. The candidate has not moved. Do not retry the unchanged SHA or treat a run on the repair branch as evidence for it.

If a new candidate is selected, pin it explicitly, run the single npm producer, and reconcile prior receipts against the new source/build identities before carrying anything forward. Do not automatically redispatch the other lanes.
