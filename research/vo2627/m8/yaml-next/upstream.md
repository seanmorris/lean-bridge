# Dumping a keep-chomped block can remove trailing line feeds

Draft for upstream review. Nothing has been submitted.

With Lean 4.37.1 and [L4YAML 9415063](https://github.com/nasa-jpl/L4YAML/commit/94150639e46ae891ca609d8e195138548af0dc36), the literal block `"|+\n\n"` parses to the single-character string `"\n"`. Dumping the value produces `"|\n\n"`. Reading this again gives `""`. The ordinary and indexed parsers agree at both steps.

The expected property is that parsing the emitted text recovers the original scalar content. A keep indicator or an escaped quoted scalar would both be acceptable. This example needs no assumptions about preserving the original presentation.

From a built L4YAML checkout at that revision, run the [standalone Lean file](Repro.lean) with `lake env lean --run /path/to/Repro.lean`. It exits unsuccessfully when either reader loses the line feed.

```text
ordinary "|+\n\n" → some "\n" → "|\n\n" → some ""
indexed "|+\n\n" → some "\n" → "|\n\n" → some ""
```

The local [native comparison](followup/README.md) includes a proposed writer change and the larger corpus. The unmodified writer loses line feeds even when the bridge is absent. The [follow-up draft](installed/upstream-review.md) includes test results for both readers.

The larger [case generator](cases.mjs) also covers `>+`, a sibling key, explicit indentation and nonempty text followed by multiple line feeds. The [raw results](evidence/scanners.json) record the initial content, the emitted text and the content after reading the output. Both raw paths changed 32 of the 132 test cases.
