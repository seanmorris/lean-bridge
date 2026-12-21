# Reconcile the family results with the versioned type inventory

The candidate for [PR #11](https://github.com/seanmorris/lean-bridge/pull/11)
is `1600adc6bdbf739d58c9fcd24f36f369f40e064c`. Its Binding IR lists
eleven host targets. The type inventory still listed five, so the structural
validator stopped before counting a single cell. The follow-up adds the six
missing target names (Perl, PHP, C, C++, Rust and WIT/WASI). It changes no host
mapping, evidence state, exclusion or release archive.

With those names aligned, inventory v0.109.0 covers 49 shapes, 17 profiles,
both author routes and 6,732 required cells. There are no reviewed exclusions.
The table counts cells, not packages, CI jobs or failing tests.

| Family owner | Required cells | No host type recorded | Analysis not passed | Installed execution not passed |
| --- | ---: | ---: | ---: | ---: |
| #1218 primitive | 3,230 | 0 | 0 | 0 |
| #1219 collection | 1,530 | 0 | 0 | 0 |
| #1220 generics, checked values and proofs | 1,054 | 0 | 0 | 0 |
| [#1221 ownership and callbacks](host-lifetime-acceptance-20261127.md) | 680 | 596 | 606 | 606 |
| [#1222 effects and failures](effect-failure-crosswalk-20261126.md) | 102 | 102 | 102 | 102 |
| [#1223 async delivery](async-delivery-crosswalk-20261125.md) | 136 | 112 | 136 | 136 |
| **Total** | **6,732** | **810** | **844** | **844** |

Generation, compilation and packaging each also have 844 cells not marked
passed. Of the 844 installed cells, 691 have no observation at all.
The family reviews above record executed cases separately. A row missing
from the inventory is not evidence that its implementation failed. Conversely,
a completed family review does not prove that the current release archive
passed every stage.

- **#1213:** join each missing host mapping to its profile, shape, author
  route and position. Record the actual type, ownership and limits. A
  signature that exposes no host value needs an explicit explanation.
- **#1216:** reconcile the 844 analysis and 844 compilation states with
  the original elaboration and compiler evidence. Do not infer compilation
  or reproducibility from an installed application's output alone.
- **#1217:** join the corpus clients and their observed positive, negative
  and boundary results to the matching rows. Preserve distinct callback
  directions, failure modes, runtime profiles and author routes.
- **#1224:** independently reinstall packages from the pinned release.
  The [first npm shard](https://github.com/seanmorris/lean-bridge/actions/runs/46093749516)
  covers owned checked records. It is not a replacement for the other
  archives or for the three reconciliations above.

To reproduce these counts, load `readTypeSurfaceContract()` from
[`src/adoption/type-surface.mjs`](../../src/adoption/type-surface.mjs) and group
`typeSurfaceCells(document, contracts)` by `owner`. Count null `hostType`
and stages whose `state` is not `passed`. This checks the governing schema,
not the cited artifact bytes. Use `readTypeSurface()` for that separate check.

## Installed package review, 19 December 2026

The [release comparison](../../scripts/compare-package-repair-coverage.mjs)
now matches the installed positions on product
`f3376a057d6bef9e0a88ea157d7e21c4245dfcf9` to the consumer reference
by profile, shape, author route and position. Run from a checkout with the
retained evidence and comparison commits:

```sh
node scripts/compare-package-repair-coverage.mjs --check --process-audits --reference-review |
  jq '.referenceReview | del(.rows)'
```

The review found 6,698 installed positions, including proof parameters.
The 34 proof results are compiler controls. Of the installed positions, 5,854
have reference credit and 844 need review: 691 lack an observation and 153
have an earlier observation. The SHA-256 of the canonical sorted pending IDs
is `85c593f3dd604b076cb8e6ea8a78d1a40597f0d8f1615fdee0a1db62c0a89868`.
These counts describe the inventory at review time, not a permanent target.

Use `.referenceReview.rows[] | select(.group == "npm-exchange")` as the
filter to inspect the largest group (170 positions). Each row identifies
the process group, earlier observation, recorded host type and outstanding
stages. Check the [process group definition](../../scripts/lib/stock-process-reconciliation.mjs)
for the underlying receipts. The report rejects incomplete or overlapping
process coverage. It does not award credit or change the inventory.

### Example: a pending npm cursor signature

The ordinary-source observation `ordinary-compiler-node-javascript-3`
records a compilation rejection for five different effect shapes. The
[installed cursor check](../../scripts/lib/repaired-cursor-inventory.mjs)
identifies ten async-iterator signatures: five npm profiles on each author
route. The [reinstall record](package-repair-f3376a0/async-cursor.json)
preserves separate component, binding and declaration hashes for each route.

The [typed caller](../../tests/fixtures/candidate-npm-gap-clients/cursor-pressure-typed.mts)
assigns the result of `open_cursor` to `AsyncIterableIterator<Meter>` and
requires a compile error for `Iterator<Meter>`. The [application](../../tests/fixtures/candidate-npm-gap-clients/cursor-pressure.mjs)
checks demand, concurrent pulls, cancellation and finalization. The
[validator](../../scripts/lib/installed-cursor-pressure.mjs) checks the
installed Node, page, React and worker results before and after relocation.

Review the exact generated declarations and compiler inputs for each route
before splitting that signature out of the older observation. A typed caller
shows assignability, not the complete declaration. Neither that caller nor
the cursor receipts establish support for the other four effects.
