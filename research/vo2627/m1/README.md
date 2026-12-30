# M1 compatibility baseline

**VO #2628 · #2668 and #2669 · Passed on 30 December 2026**

The reference is `407abaf19be0058932e3e95365ab5f16056d6757` with Lean 4.37.1. Both extraction profiles reproduced all 23 declarations. The ordinary and independently reviewed package builds passed with the same existing JavaScript, strict TypeScript and C callers. This records compatibility before M2 changes the experimental validator. It introduces no new supported sites.

## Read the results

| Profile | Ordinary projections | Unsupported | Successful reviewed replays | Refused on review |
| --- | ---: | ---: | ---: | ---: |
| [Native](../../vo2662/evidence/native-library-v1-results.json) | 9 | 14 | 6 | 3 |
| [Component](../../vo2662/evidence/component-scalars-v1-results.json) | 9 | 14 | 6 | 3 |

The six replays are `both`, `checked`, `first`, `repeated`, `second` and `tree`. The other three ordinary projections still fail review because a named argument contains a cycle. Both profiles refused the same paths.

| Site | Exact path |
| --- | --- |
| `Probe.box` | `lean:Probe.TreeBox.source.extensions.lean-lang.org/instantiation.arguments[0]` |
| `Probe.entries` | `lean:Probe.TreeEntries.source.extensions.lean-lang.org/instantiation.arguments[0]` |
| `Probe.phantom` | `lean:Probe.TreeTag.source.extensions.lean-lang.org/instantiation.arguments[0]` |

Both profiles retain distinct `lean:Probe.A` and `lean:Probe.B` identities for `Box Nat`. The checked input selects `Probe.accept`, and the proof field stays erased. `TreeTag` retains the phantom `Tree` argument while storing only `count`. [Extra.lean](Extra.lean) adds two controls outside the 23. `NatChild.toBase` resolves to `NatBase` and `pairs` copies an array of string and natural-number pairs without granting dictionary operations. The original inherited recursive case remains unsupported.

| Route | Offline npm results | Relocated C results |
| --- | --- | --- |
| Ordinary exports | [1,010 checks and 1,005 rejections](v1/ordinary/npm/consumer.json) | [1,013 checks](v1/ordinary/c/consumer.json) |
| Independent review | [1,010 checks and 1,005 rejections](v1/reviewed/npm/consumer.json) | [1,013 checks](v1/reviewed/c/consumer.json) |

Each of the four combinations built twice in clean roots. Each installed consumer ran after the producer was removed. The observed package reports match [#2662](../../vo2662/README.md) byte for byte. The test harness compares the two archive digests, checks the handoff receipts and verifies the installed code. [The results](v1/tests.json) record 11 package and review tests, eight dictionary tests and both legacy installations. The native tests selected C only. C++ appears in a shared test title. The remaining consumer profiles are outside M1.

## What changed between runs

* **Unchanged inputs.** Two independent source roots and the separate candidate `3f88cb9e38f60e6c6096464a1e2d04259b933792` produced the same 20 corpus files, excluding timings. The [pins](v1/control/pins.json) list candidate file changes. Only the corpus was rerun on the candidate. All new packages used the reference.
* **Changed inputs.** Reversing the requested 23 exports and six reviewed exports changed their order in the requests. Adding a compiled, unrelated module changed the module list and source evidence. Both changed invocation, report and elaboration hashes. [The comparison](collect-corpus.mjs) checks the requests, declarations, diagnostics and result rows and permits only the recorded input and attestation differences. [Digests](v1/corpus-digests.json) pin the full outputs. The authored review bytes stayed identical.
* **Different routes.** Generic packages have ten matching exports. Authored documentation, local parameter names and elaboration attestations differ. They affect the full IR digest and may affect generated text, archives, source and package receipts. Each route retains its own bytes. [The TypeScript check](compare.ts) verifies assignment in both directions with strict checking and `skipLibCheck` disabled. The npm ABI 7 descriptors and dispatch symbols are identical. Both sets of C layouts match across routes. The ABI 1 adapter uses a 64-byte `NatBox` on this host and the public GMP 6.3.0 wrapper uses 32 bytes. [The layout probe](layout.mjs) uses the compiler for sizes, alignments and offsets.
* **Older installed readers.** The unchanged `81450fe` preview ran its ordinary and reviewed Ticket, YAML and worker examples offline. Both shared the runtime archive of the new npm controls. The original ABI 12 descriptors retain route-specific control symbols, native metadata and binding hashes. All 26 Ticket contracts match after local parameter names and borrow anchors are resolved by position. Cross-package lifetime tokens remain distinct. The version 4 reader authenticated each compiled IR against its own manifest. The v3 reader refused the owned v4 fixtures. This covers the pinned readers and Linux x64 runtime only.

## Inspect the records

[The source and tool pins](v1/control/pins.json) tie #1216 to the elaborator and semantic model, #1433 to the generic and independent-review fixtures and npm closure, and #1439 to the prior host rollout history. #2662 supplies the immutable compiler observations, diagnoses and installed reports. The [runtime identity](v1/ordinary/npm/runtime-identity.json) lists individual loader hashes. The [native runtime](v1/ordinary/c/runtime.json) records the shared libraries and Lean build.

* [Corpus](v1/corpus/) contains canonical v3 bytes for ordinary results, their six-site subset, the authored replay input and the fresh replay. The historical probe derives its replay from public signatures. The installed package tests use a separate handwritten review.
* [Ordinary](v1/ordinary/) and [reviewed](v1/reviewed/) contain configurations, IR, headers, declarations, models, layouts, manifests, receipts and reports. [Ticket](v1/ticket/) contains actual v4 bindings and private ABIs. [Control](v1/control/) also preserves full and result-only checked-record v4 fixtures.
* [The observer](observe.mjs) copies selected build artifacts to scratch immediately before the harness removes them. It calls the original removal function. The collector checks the resulting bytes against both builds and historical digests. The evidence archive contains metadata and public surfaces. Large C archives, SDKs and runtimes stay outside it.

## Replay

From this directory, use Linux with Node 22.24.0, Bash, Python 3, util-linux and GNU coreutils. The offline check needs no network, SDK, compiler or package installation. Keep `research/vo2662` beside `research/vo2627`.

```bash
bash run.sh check
```

For the full producer run, use the prepared workspace or set `REPO` to a checkout with both commits, `node_modules` and `.toolchains`. Set `LEGACY` to the unpacked `81450fe` preview folder containing `REVISION` and `SHA256SUMS`. Supply the browser SDK in `LEAN_BRIDGE_RUNTIME_ROOT` and lazy runtime in `LEAN_BRIDGE_LAKE_RUNTIME_ROOT`. [The earlier setup](../../vo2662/reproduce.md) describes the toolchain. [The runner](run.sh) defaults to the prepared local paths. It uses two low-priority CPUs, extracts disposable source archives and prints a new result directory under `/var/tmp`. It never refreshes the baseline.

```bash
bash run.sh full
```

The checksums detect drift. Authenticating independent compiler and package claims requires trusted tools and a rebuild. The original receipts and local observations are unsigned.

## Adding supported sites later

Keep v1 and #2662 unchanged. For a future probe directory with both `*-results.json` files, pass a separate reviewed JSON array to the site comparison. Each changed declaration needs a profile, identity, VO decision number and exact old and new result objects. [The empty v1 list](changes.v1.json) permits no changes. Missing, duplicate, stale and mismatched entries fail. [The tests](negative.test.mjs) include a synthetic example and eight mutations of a disposable copy.

```bash
node sites.mjs /path/to/future-probe /path/to/reviewed-changes.json
```
