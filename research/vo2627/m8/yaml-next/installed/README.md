# Installed L4YAML writer comparison

**30 December 2026 · Local review for VO #2651.** The [upstream patch](l4yaml-keep-breaks.patch) is based on [9415063](https://github.com/nasa-jpl/L4YAML/commit/94150639e46ae891ca609d8e195138548af0dc36). See the [PR draft](upstream-review.md) and [interactive examples](report.html). Start with the [issue draft](upstream-issue.md) and [submission checklist](review/README.md). The upstream vocabulary check failed on the partial build, so the change remains local. Keep the 0.7.0 pin and its existing backports until a reviewed revision passes the same tests.

The input `"|+\n\n"` reads as one line feed. The original writer loses the keep indicator, so the next read returns an empty string. The proposal derives a suitable indicator when metadata is missing. It also protects leading whitespace and folded breaks. A final line feed in a kept block already separates the next entry or document.

## What the packages did

| Installation | Inputs | Refusals in 1,566 scalar cases | Refusals in 48 streams |
| --- | ---: | ---: | ---: |
| Original typed npm packages | 1,799 | 495 | 36 |
| Typed npm packages with writer change alone | 1,799 | 0 | 36 |
| Both changes, ordinary Views | 1,799 | 0 | 0 |
| Both changes, reviewed Views | 1,799 | 0 | 0 |
| Original indexed npm and Python, each | 1,727 | 495 | Single document |
| Proposed indexed npm and Python, each | 1,727 | 0 | Single document |

A refusal means the read-back check prevented a write that would change scalar text or structure. Both native readers agreed. The original `Dump.dumpDocuments` changed 36 of the 48 streams. The proposed writer preserved all 48. The bridge independently assembles the documents, so its own extra separator still changed 36 streams. In the `stream` variant, [staging](../stage.mjs) changes only that line in the wrapper, using `Dump.endLine text`. The four-file upstream patch contains only the writer, two updated output lemmas and tests.

The [test sets](samples.mjs) include 185 existing typed inputs, 1,566 scalar cases and 48 three-document streams. The first 185 include 132 scalar cases that overlap the larger set. The single-document clients skip the 24 demo inputs and the streams. [Stream fixtures](stream-cases.json) exercise literal and folded styles at the root and under a key, at each document position. Input totals count executions.

All six npm installations matched in Node, Chromium, Firefox and WebKit. The typed packages exercised copying, normalization, canonical output, View traversal, disposal, worker cancellation, stale handles, replacement and the demo limits. Both Linux wheels produced the same rows as their corresponding indexed npm clients on CPython 3.11.2 and 3.12.14. The installed clients use separate, relocated directories. The [summary](summary.json) and [saved evidence](evidence/) bind the output to the package, source and caller hashes. The suffix `-node.json` designates the harness output even for the Python subprocess.

## Review limits

All 306 focused dumper checks passed. The revised guards [failed 12 assertions](evidence/negative.txt) against the unchanged writer. The original guards passed there. See the [axiom report](evidence/axioms.txt) for the seven definitions and two existing `native_decide` proofs. Full upstream CI, project-wide censuses and the comment-aware writer remain outside this test.

[The second pass](../followup/second.json) records existing type changes at zero-based demo indices 3, 6 and 23, and different spelling on a second write at 21 and 23. The patch also removes a redundant blank line in demo cases 1 and 2. Review any fixture updates separately. The tests concern selected content and do not guarantee byte preservation.

## Bridge architecture review

The [permanent review lenses](../../../../../docs/architecture/README.md#permanent-review-lenses) apply to this local comparison.

| Lens | Effect |
| --- | --- |
| Shared runtime | All npm installations used the same runtime archive. [Receipts](receipts.mjs) verify its digest. |
| TypeScript and npm | Installation exercised the existing generated API. No binding or declaration changes. |
| Proof, trust and identity | [Axiom output](evidence/axioms.txt) covers the touched library declarations. Receipts and [source records](evidence/source/) identify the tested bytes. |
| Reproducible composition | The comparison used a local host build. Nix isolation remains untested. |
| Host neutrality | JavaScript and Python clients agree on the indexed cases. WIT and WASI status is unchanged. |
| Discovery metadata | Existing exports and binding metadata remain in effect. No registry or catalog changes. |
| Adoption | Callers use the same APIs. Some emitted YAML loses a redundant separator. |
| Independent composition | [Results](summary.json) distinguish authoring routes, clients, control packages and bridge behavior. The release matrix keeps its original scope. |

## Replay

From this directory, use Node 22.24.0, Python 3, Bash and GNU coreutils. The package ZIP contains both sets of archives. The Git branch contains the source and evidence. `PACKAGES` and `CONTROLS` can point to the extracted `installed/packages` and `yaml-next/packages` respectively.

```bash
bash run.sh check
bash run.sh node
PYTHON=python3.11 bash run.sh python
PYTHON=python3.12 bash run.sh python
# Combine Node and one Python interpreter.
bash run.sh install
# Repeat the npm checks in all three browser engines.
bash run.sh browser
```

Installation is offline. The wheels require Linux x86-64 with glibc 2.38 or newer and pip. The host glibc 2.36 correctly rejected the wheel tag. Both Python versions ran with a private Debian glibc 2.41 loader. No system libraries or wheel tags were changed. Browser replay needs Vite, Playwright and its three browsers. Install those dependencies in the checkout or expose them through a parent `node_modules` directory. Set `WEBKIT_BIN` if WebKit needs a launcher.

For native replay, point `UPSTREAM` at a local L4YAML Git repository containing the base commit. Lean 4.37.1 and Lake are required. The comparison uses a disposable copy. A new `OUT` path retains the replay directory.

```bash
UPSTREAM=/path/to/L4YAML bash run.sh native
# Rebuilding the packages also requires the full bridge checkout and host toolchain.
UPSTREAM=/path/to/L4YAML OUT=/absolute/new/directory bash run.sh build
```

The [host setup](../host.sh) supplies the runtime and toolchain. The primitive npm builds used the local test transport. The other builds used the host backend. The indexed build used a [local hook](long-proof.mjs) to allow up to 600 seconds instead of 120 for the initial elaboration of `ScannerCorrectness.lean` on two shared CPUs. CI timeouts and compiler sources are unchanged. These local builds carry no release attestation. Rebuilding compares archive hashes with the recorded toolchain.
