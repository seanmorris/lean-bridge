# L4YAML integration rehearsal

**30 December 2026 · Hold the upgrade.** Keep the demo on [0.7.0](https://github.com/nasa-jpl/L4YAML/commit/d5cf364dd623863b4c4ccae06bb6753e2c12df72) and retain the local backports for that pin. The [integration revision](https://github.com/nasa-jpl/L4YAML/commit/94150639e46ae891ca609d8e195138548af0dc36) passes the [#750](https://github.com/nasa-jpl/L4YAML/pull/750) and [#753](https://github.com/nasa-jpl/L4YAML/pull/753) cases without applying either patch. It still emits text that loses line feeds. The [two-line reproducer](upstream.md) needs no bridge code. No upstream issue, release or package change was made.

A [separate native writer trial](followup/README.md) reduced the number of changed values from 495 to zero on the larger 1,566-input corpus. It passed 306 focused tests. The [installed comparison](installed/README.md) tests the proposed change separately from the original measurements below. It includes a second change to the bridge for multi-document streams.

## What changed

| Test | Installed 0.7.0 with backports | Integration revision |
| --- | ---: | ---: |
| Block scalar values matching the independent expectation | 108 of 132 | 132 of 132 |
| Block scalar normalization refusals | 16 | 32 |
| Raw dump and reparse changes, tested directly in native Lean | Not measured | 32 |
| Successful canonical writes preserving the selected scalar | See the recorded baseline | 132 of 132 |

A refusal means the read-back guard caught a changed value. Comparing refusal counts alone would miss 24 bad reads on the pin. On the candidate, 24 newline-only cases and eight nonempty cases with multiple trailing line feeds change on raw output. Both ordinary and indexed normalization refuse each change. Successful canonical output preserved the selected text in these cases. This observation does not promise preservation of tags, formatting or arbitrary numeric types.

[Independent expectations](cases.mjs) cover literal and folded blocks, clip, strip and keep, empty content, explicit indentation, scalar roots and fields followed by another key. The [Lean check](Scanner.lean) checks 44 boundary equations related to [#863](https://github.com/nasa-jpl/L4YAML/pull/863), compares both native readers with the View and records raw dumps. Seven complex documents and seven constructed keys exercise the earlier writer fixes. The 185 stream inputs include the 24 demo documents, seven complex documents, 22 integration controls and 132 block scalars. Constructed keys are separate. The indexed pilot runs 161 inputs, excluding the 24 demo documents.

## From source to the client

[Staging](stage.mjs) reads the exact Git objects of 9415063. Native Lean uses all 54 imported upstream modules byte for byte. In the staged bridge wrapper only, the earlier optimized loop is replaced by the upstream scanner loop with a reflexive equality proof. The limits and read-back guards remain active. [Browser staging](browser.mjs) adapts 21 modules for the Init runtime. It removes compiler-only metadata and optional codecs and uses the existing array-backed anchor index. These adaptations are separate from the two writer backports.

The [builder](build.mjs) uses the local test transport for the primitive copy package and the host backend for both owned Views builds. The reviewed build overlays the recorded M6 exports and binding IR after staging. Both use the same compiled copy package. The [five package receipts](evidence/receipts/) identify the exact runtime and archives. This local experiment establishes neither Nix isolation nor release provenance. Pin and candidate have identical package names and versions. Never mix them in one installation.

The relocated clients exercise copy, normalize, canonical, View traversal and disposal, edits, a pre-aborted read, cancellation after dispatch with two pending requests, invalidation and worker replacement. The Node tests also repeat the demo's input, token, depth, alias expansion and recovery checks. Three sessions for each of three installations in Chromium, Firefox and WebKit repeated all 185 inputs. [Selection times](times.md) include both reuse and fresh parsing. Taking a child on a fresh parse was faster than copying in all nine comparisons. Short warm reads can fall below timer resolution.

## Replay

Run these commands here. Node 22.24.0, Python 3 and GNU coreutils suffice for saved evidence. Use the ZIP for the offline archives. Source builds use the full Git branch and the same Lean 4.37.1 and Wasm toolchain as the project.

```bash
bash run.sh check
bash run.sh install
# Requires Vite, Playwright, its browsers and the host libraries for WebKit.
bash run.sh browser
# Point to a checkout with the exact revision already fetched.
UPSTREAM=/path/to/L4YAML bash run.sh native
# In the full bridge checkout with the prepared inputs described in host.sh.
UPSTREAM=/path/to/L4YAML OUT=/absolute/new/directory bash run.sh build
```

`PACKAGES` overrides the directory containing `typed`, `views`, `web`, `ordinary` and `reviewed`. The research-only workspace mirror uses `inputs/` for the demo sources when the surrounding checkout lacks them. The install step is offline with lifecycle scripts disabled. Set `WEBKIT_BIN` if the host requires a launcher and `RESULTS` to save new browser timings. For a build, supply the local paths in [host.sh](host.sh), including the prepared shared runtime and task inputs. A changed digest stops the comparison. Check the source, build and installation inputs before accepting new evidence.

A passing check reproduces the **known failure** as well as successful behavior. On a revision that fixes output, re-run the reproducer, review all changed read and write expectations, restore the scanner performance comparison, and rebuild the installed npm and Python pilots before proposing a pin change. Remove the two backports only in a reviewed dependency update. The separate [writer report](installed/report.html) includes the installed Python wheel and indexed npm pilot.
