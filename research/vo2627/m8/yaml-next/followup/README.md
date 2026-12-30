# Native writer proposal for L4YAML 9415063

**Local review only.** [writer.patch](writer.patch) adapts the earlier local writer change `008bf74` to [the integration revision](https://github.com/nasa-jpl/L4YAML/commit/94150639e46ae891ca609d8e195138548af0dc36). It preserves the newer key handling and alias guards. Apply it only in a disposable comparison tree. No scanner patch or local complex-key backport is needed. The [installed comparison](../installed/README.md) uses separate local packages. The release pin is unchanged. The [upstream draft](../installed/upstream-review.md) includes three more stream guards.

## Results

| Native check | Integration revision | With writer proposal |
| --- | ---: | ---: |
| First scalar reads matching the earlier fixture | 1,566 | 1,566 |
| Selected scalar changes on dump and reparse | 495 | 0 |
| Refusals on the 132 focused block cases | 32 | 0 |
| Successful normalizations in the 185-input stream set | 141 | 173 |
| Changed typed values among successful normalizations | 3 | 3 |
| Different text on the next normalization | 2 | 2 |

The ordinary and indexed readers agreed on every entry. [Inputs](inputs.json), [expected values](expected.json), [unmodified results](upstream.jsonl) and [proposed results](fixed/observed.jsonl) use the earlier local block-scalar study. These cases include mappings, sequences, root scalars, both block styles and LF, CRLF and CR. The two corpora overlap. Do not add their counts. The reader comparison concerns the selected scalar. It does not establish full document equality or cover the separate whitespace study.

The [306 focused upstream tests](fixed/report.txt) passed with the patch, as did the updated guard and round-trip proof modules. All seven constructed keys and seven complex documents retained their previous results. The change derives a chomping indicator from actual trailing text when metadata is absent and avoids adding a second separator after a kept line feed. It also handles folded line breaks and leading whitespace. This is a candidate for upstream review.

## Compatibility

On the 24 demo examples, zero-based entries 1 and 2 each lost one redundant blank line before the next sibling. Both still parsed to the original typed values. The [second pass](second.json) checks all successful normalizations. Entries 3, 6 and 23 change typed values even without the patch. For example, the string `"true"` can replace a Boolean. Entries 21 and 23 change spelling on a second write. The existing guards compare scalar text and structure. They do not promise preservation of every type or byte-for-byte output.

Run `UPSTREAM=/path/to/L4YAML bash run.sh writer` from the parent directory. This verifies the unmodified stage first and [applies the proposal](replay.sh) to a fresh copy. The original measurements in the parent directory still use the unmodified integration branch. Review the two formatting changes, regenerate the affected expectations only after review, and repeat installed package tests with a corrected upstream writer before a release.
