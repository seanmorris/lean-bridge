# L4YAML contribution review

**Local draft on hold.** The focused tests passed. The vocabulary check reported 112 unresolved names after that build, and the full suite has yet to run. No issue, branch or pull request was sent to NASA JPL.

## Submission order

1. Check for an existing writer issue. The [contributing section](https://github.com/nasa-jpl/L4YAML/blob/94150639e46ae891ca609d8e195138548af0dc36/README.md#contributing) asks for an issue before substantial work. The local experiment preceded this check. The [issue draft](../upstream-issue.md) provides a two-line example and asks about the proposed scope. [#865](https://github.com/nasa-jpl/L4YAML/issues/865) covered the scanner. Discuss the writer separately before proceeding upstream.
2. Use `fix/preserve-block-line-feeds` from `nasa-jpl/L4YAML` at [9415063](https://github.com/nasa-jpl/L4YAML/commit/94150639e46ae891ca609d8e195138548af0dc36), the tested head of `fix-a-grammar-completeness`. Recheck the integration head and rerun the tests if it changes. The [patch](../l4yaml-keep-breaks.patch) touches four files for one writer fix. It leaves the bridge, release branch, compiler and dependency pins alone.
3. Follow the [build instructions](https://github.com/nasa-jpl/L4YAML/blob/94150639e46ae891ca609d8e195138548af0dc36/AGENTS.md#3-build-and-gates). Record the exit code of `lake -d suite build` directly. Recheck `lake run check-gate-vocab` after the full build. Recheck the text gates and run the remaining project checks, including the import and build closures, serialization, hygiene and test executables. Investigate any changed count before updating a pin.
4. Refresh the opening census table in the [PR body](../upstream-review.md), state the final checks and link the issue. The subject is `fix(dump): preserve trailing line feeds in block scalars`. Follow the [PR conventions](https://github.com/nasa-jpl/L4YAML/blob/94150639e46ae891ca609d8e195138548af0dc36/.devin/skills/l4yaml-pr-conventions/SKILL.md), including a clean working tree before pushing. This is a writer fix outside the Row 12 proof campaign.

## Results on the proposed change

The [local revision](../evidence/upstream/revision.txt) used Lean 4.37.1 on Linux x86-64. [Exit codes](../evidence/upstream/exits.txt) identify each check, including both failed attempts at the vocabulary check. The available disk space could accommodate the focused build. An earlier full build used about 10 GB of space. Only about 2 GB was free during this review.

| Command from the L4YAML root | Result |
| --- | --- |
| `lake -d suite build Tests.Guards.Dump Tests.Guards.Proofs.DumpRoundTrip Tests.DumpRoundTrip` | [64 jobs passed](../evidence/upstream/focused-build.txt) |
| `lake -d suite exe dumproundtrip` | [306 of 306 passed](../evidence/upstream/dumper.txt) |
| `lake run check-theorem-keyword` | [Passed](../evidence/upstream/check-theorem-keyword.txt) |
| `lake run check-reflection-index` | [Passed](../evidence/upstream/check-reflection-index.txt) |
| `lake run check-doc-graphs` | [Passed](../evidence/upstream/check-doc-graphs.txt) |
| `lake run check-closure-log` | [Passed](../evidence/upstream/check-closure-log.txt) |
| `lake run check-scripts-lean` | [Passed](../evidence/upstream/check-scripts-lean.txt) |
| `lake run census-dashboard -- --check` | Passed. The dashboard found each registered field. |
| `lake run census-dashboard -- --diff 94150639e46ae891ca609d8e195138548af0dc36` | [No recorded pins moved](../evidence/upstream/final-diff.txt) |
| `lake run check-gate-vocab` | [Failed](../evidence/upstream/final-vocab.txt). The partial build had 112 unresolved names, with zero expected. |
| `lake env lean /path/to/installed/Axioms.lean` | [Seven definitions and two existing output lemmas inspected](../evidence/axioms.txt) |

The [proof discipline](https://github.com/nasa-jpl/L4YAML/blob/94150639e46ae891ca609d8e195138548af0dc36/Blueprint/06-discipline.md) reserves new proofs for a named capstone with adversarial tests. This change updates two closed examples. It adds no lemma or theorem. The new helper `endLine` is called when writing lists, mappings and streams. The guards exercise first, middle and last positions. No census values were adjusted to accept the change.

## Independent comparison

Extract the review ZIP and set `review` to the absolute path of this directory's parent, `l4yaml-review/installed`. Run from a clean disposable L4YAML checkout at the base commit. The [Lake script](lakefile.lean) uses the separately supplied fixtures and both native readers. Only the four-file patch belongs in L4YAML.

```sh
review=/absolute/path/to/l4yaml-review/installed
lake build L4YAML.Parser.Composition L4YAML.Parser.IndexedComposition L4YAML.Output.Dump
lake -d "$review/review" run verify "$PWD" "$review" original
git apply --check "$review/l4yaml-keep-breaks.patch"
git apply "$review/l4yaml-keep-breaks.patch"
lake -d suite build Tests.Guards.Dump Tests.Guards.Proofs.DumpRoundTrip Tests.DumpRoundTrip
lake -d suite exe dumproundtrip
lake -d "$review/review" run verify "$PWD" "$review" patched
```

The original run expects 495 changed values among 1,566 cases and 36 changed streams among 48. The patched run requires zero in both sets. The local bridge change to document joining has its own installation tests.
