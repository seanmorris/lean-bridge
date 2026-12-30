# Recursive generics and portable type identity

**VO #2662 · Research phase under #2627 · 30 December 2026 · For discussion**

**Recommendation.** Give every closed Lean application a compiler-verified identity. Keep public names in a separate mapping. Preserve existing explicit aliases, generate a stable default for an unnamed application and allow an author override. Treat dictionary operations, wire layout and ownership as separate choices, each subject to review. Start with copied values and intact record wrappers. Keep the 128-level limit pending the separate #2600 investigation.

This work used an isolated archive of the #2627 checkpoint `407abaf` with Lean 4.37.1. The active checkout predates the dictionary and companion work. No production compiler, bindings, public interfaces, CI budgets, published packages or PR #35 were changed. The implementation plan remains on hold.

## Evidence behind the recommendation

* **A source alias cannot resolve every recursive site.** Both `NatChain` and `TextChain` fail discovery when their tails refer back to the underlying application. A graph keyed by closed applications can close those edges without conflating their two item types.
* **Storage cannot identify a specialization.** Component and native extraction each admitted 9 of 23 signatures. Reviewing the extracted public signatures admitted six. `Box Tree`, `Entries Tree` and `Phantom Tree` failed on the cycle at argument zero. The phantom stores only a count. The argument still belongs in the review.
* **Names have independent compatibility costs.** A and B have equal specialization evidence and distinct public IDs. A simulated new import made a unique alias choice ambiguous. A Rust generator refused the function name `box`. A public rename in scratch IR resolved the conflict. An internal key can stay stable through all three cases.
* **The limit counts physical levels.** The component codec handled 64 nested array branches, 42 with a wrapper and 32 with a wrapped array of pairs. Removing the wrapper in a physical model saves a slot per branch. A real optimization still needs authenticated conversions, preserved semantics and installed failure tests.
* **Views need an explicit lifetime.** The installed YAML consumer exercised sparse reads, disposal, stale and foreign references, retention and persistent edits. For one of 128 values a View took 1.05 ms versus 1.57 ms for a copy. Reading all 128 individually took 14.97 ms versus 1.54 ms for a copy. A copy is still the default for a detached result.

## Where to inspect the work

| Question | Evidence |
|---|---|
| Where does the current pipeline depend on a name, layout, receipt or owner? | [Dependency map and qualification gates for all 17 profiles](dependencies.md) |
| Which of the four designs should we adopt, and how would every example behave? | [Proposed decision and per-type dispositions](decision.md) |
| What passed, what failed and what did it cost? | [Installed results, depth, work, code size and timing](measurements.md) |
| What would have to change before shipping? | [IR, ABI and receipt migrations, risks and eight proposed milestones](migration.md) |
| How can the observations be checked? | [Reproduction guide](reproduce.md), [fixture](Corpus.lean), [runner](run.sh), [offline checks](check.mjs), [raw evidence](evidence/) and [checksums](SHA256SUMS) |

The 17-profile audit includes 119 source probes, with 118 reproducible results and one naming refusal. Installed generic and recursive controls cover JavaScript, strict TypeScript and C. The recursive suite also runs C++. The existing dictionary reference and YAML View preview are separate controls. Their success does not qualify a combined recursive generic API.

## Decision requested

Should #2627 adopt the closed application key and separate public bindings, with a preserved copy path as the first implementation target? The proposed sequence keeps dictionary selection, live owners, transparent transport and any depth change independently reviewable. It leaves the existing implementation plan in place until that decision.

Related work includes #1216, #1433, #1439, #2600 and the dictionary and performance work in #2629, #2632 and #2652.
