# fix(dump) Preserve trailing line feeds when writing block scalars

Proposed base is [fix-a-grammar-completeness at 9415063](https://github.com/nasa-jpl/L4YAML/commit/94150639e46ae891ca609d8e195138548af0dc36).

After the scanner change in [#863](https://github.com/nasa-jpl/L4YAML/pull/863), both readers correctly preserve the one line feed in `"|+\n\n"`. When the parsed scalar has no block metadata, the writer defaults to clip and emits `"|\n\n"`. Reading that text produces an empty string.

## Proposed change

- When block metadata is absent, choose strip for no terminal break, keep for newline-only text or multiple trailing line feeds, and clip for a single terminal break after content. Continue honoring explicit chomping metadata.
- Preserve breaks between ordinary folded text lines. Quote a scalar when auto-detecting indentation would consume leading whitespace belonging to its content.
- Reuse a final break before the next sequence item, mapping entry or document marker. Adding another break to a kept block would change the value.

This leaves the scanner and parser unchanged. Textual output can change. For example, a literal block with no final break now uses `|-`, and the separator after a kept block no longer inserts a redundant blank line.

## Checks on the proposed base

The focused dumper suite passed 306 of 306 checks. The updated dump guards and the existing proof round-trip guards compiled. Twelve guard assertions failed when run against the original writer, including the first, middle and final stream positions. The original guards passed on that writer.

Both readers matched the expected scalar on the first read for all 1,566 cases in a separate corpus. On dump and reparse, 495 selected values differed before this change and zero differed after it. Cases include literal and folded styles, root scalars, mapping values, sequence items and LF, CRLF and CR line endings. An additional 48 three-document streams had 36 changed values before and zero after through `Dump.dumpDocuments`.

The inspected definitions use only `propext`, `Classical.choice` and `Quot.sound`. The two edited output lemmas retain their existing `native_decide` proofs. The local build covered the affected modules and focused tests. The full L4YAML suite and project-wide censuses still need to run.

## Reproducing in L4YAML

From a clean checkout at the base revision, set `review` to the extracted review directory. Use Lean 4.37.1 and Python 3. The first run demonstrates the loss before applying the change.

```sh
review=/path/to/l4yaml-review
lake build L4YAML.Parser.Composition L4YAML.Parser.IndexedComposition L4YAML.Output.Dump
python3 "$review/installed/check-upstream.py" original
git apply --check "$review/installed/l4yaml-keep-breaks.patch"
git apply "$review/installed/l4yaml-keep-breaks.patch"
lake -d suite build Tests.Guards.Dump Tests.Guards.Proofs.DumpRoundTrip
lake -d suite exe dumproundtrip
python3 "$review/installed/check-upstream.py" patched
```

The separate `Repro.lean` file checks the smallest example with both readers. From the repository root, run `lake env lean --run "$review/Repro.lean"` after building the relevant modules.

The scope is preservation of scalar text. It does not cover comment-aware output, exact formatting, or schema-dependent type changes.
