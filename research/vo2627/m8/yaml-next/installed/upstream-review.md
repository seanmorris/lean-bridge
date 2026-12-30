## Pins moved against `94150639e46ae891ca609d8e195138548af0dc36`

| kind | moved | reading |
|---|---:|---|
| directed (roster fields with a goal) | 0 | toward 0, not toward 0 |
| population (readings without a target) | 0 | consumer-set sizes, holder counts, thread lengths — no direction |

## Preserve line feeds when writing block scalars

After [#863](https://github.com/nasa-jpl/L4YAML/pull/863), both parsers read `"|+\n\n"` as a scalar containing one line feed. [The writer on the integration branch](https://github.com/nasa-jpl/L4YAML/blob/94150639e46ae891ca609d8e195138548af0dc36/L4YAML/Output/Dump.lean#L446) emits `"|\n\n"`. Both parsers then read the empty string.

When block metadata is absent, the writer now chooses strip for content with no final break, keep for newline-only content or multiple final breaks, and clip for one break after text. It preserves folded breaks between ordinary lines and quotes text whose leading whitespace would otherwise become indentation. A final line feed in a kept block already separates the next entry or document. Reusing it prevents an extra break from becoming scalar content.

The change affects emitted text. A literal block with no final break now uses `|-`. Explicit chomping metadata still takes precedence when writing a block. The reader, type resolver and comment-aware writer are outside this change.

## Tests and proof scope

- `Tests/DumpRoundTrip.lean` checks scalar text on reread as a root, a sequence item and a mapping value. `Tests/Guards/Dump.lean` checks emitted text and document markers at the first, middle and last positions. The original writer failed 12 of the revised output guards.
- `dump_literal_honored` and `dump_folded_honored` specify the new spelling of the same two examples. Both remain closed `native_decide` proofs. The [existing declaration roster](https://github.com/nasa-jpl/L4YAML/blob/94150639e46ae891ca609d8e195138548af0dc36/Tests/Guards/Proofs/DeadDeclarationRoster.lean) already lists both. This introduces no new theorem, lemma or capstone claim.
- `#print axioms` for `endLine`, `pushBlockScalar`, `dump`, its three affected recursive helpers and `dumpDocuments` reported only `propext`, `Classical.choice` and `Quot.sound`. The two output lemmas also use their existing per-site native evaluation axioms.

## Local verification on Lean 4.37.1

`lake -d suite build Tests.Guards.Dump Tests.Guards.Proofs.DumpRoundTrip Tests.DumpRoundTrip` passed. `lake -d suite exe dumproundtrip` passed 306 of 306 checks. The theorem keyword, reflection index, documentation graphs, closure log and script ledger checks passed. `lake run census-dashboard -- --check` passed. The opening table comes from `lake run census-dashboard -- --diff 94150639e46ae891ca609d8e195138548af0dc36`.

**Submission is on hold.** `lake run check-gate-vocab` reported 112 unresolved names after the focused build. The pin expects zero. The full `lake -d suite build` and the remaining project checks have yet to run. The table compares recorded pins only. A full build must confirm their values.
