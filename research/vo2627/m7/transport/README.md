# M7 · Retain the existing wrappers

**VO #2667 · #2677 · 30 December 2026**

Keep M4 transport and the current depth limit of 128. The trial did reduce temporary JavaScript arrays during reconstruction. It saved no frame bytes or returned containers, increased the converter from 5,260 to 5,626 bytes, and did not deliver a consistent end-to-end improvement. The result is specific to the installed Linux x86-64 Node path. It makes no claim about other host runtimes or a native layout change.

[The measured results](results.md) cover two batches on both the ordinary and reviewed routes. For example, 40 nested Children wrappers reduced temporary field arrays from 162 to 82. Median public call time for that shape increased from 6.83 to 7.30 ms on the ordinary route and from 6.29 to 6.41 ms on the reviewed route. The 30-branch nested pair case improved in both routes, with changes ranging from 1% to 18% across the four batches. There was timing variation even on unchanged direct-array controls. These samples do not establish a portable speedup.

## What changed inside the experiment

[The physical plan](projection.mjs) selects six exact record types only after admission of the M4 release and checks of logical and physical identities. The selected constructors have one stored field and no erased proofs. The converter folds that field into its child during encoding. Decoding reconstructs the named field directly instead of mapping the list of fields into temporary key/value arrays. The existing input and result validators, public declarations, native graph, constructors, runtime executable and owner cleanup stay intact.

The optimization is local to conversion. M4 already emits the child payload without a record tag. In the [paired checks](pairs.mjs), an array under Children and a direct array produced the same payload. Entries also produced exactly the bytes of an independently encoded raw array of pairs with duplicates. The checks include recursive wrappers, two occurrences of the same alias and mutually recursive Even and Odd. The inverse restores every logical wrapper. Each wrapper still contributes a visit and a depth step. Neither trial changes the 262,144-visit or 16 MiB limits.

[The installer](experiment.mjs) verifies the independent M4 archive and inventory before use, then stages two local package directories from those verified bytes. It leaves the M4 installation untouched and verifies it again at the end. The two trials have separate experimental receipts covering the exact converter, meter, public files, dispatch table, runner, physical steps, identities and limits. A changed ABI or transport needs separate explicit negotiation. The trial refuses all such changes. No altered package is distributed as an M4 release.

Every trial passed the unchanged M4 JavaScript caller with 821 assertions, including 89 expected failures. For each comparison 16 changed receipts were refused and nine invalid calls matched by exception class and diagnostic with successful recovery. Each runner checks its live arena count after dispatch. The earlier M4 C controls remain the evidence for the untouched native teardown and allocator faults.

## Measurement and limitations

- Each batch alternates the order of ten matched observations per shape after a warm-up. The second batch reverses both route order and starting converter. The four [raw reports](evidence/) contain 320 matched observations. They include per-call measurements and counters, with no outlier removal.
- Public wall time includes JS validation, the synchronous process launch, conversion, native Lean operation and return. A separate instrumented call captures input and output before any in-place limb reversal. Every pair must match byte for byte, including headers and the route identity. Directional timers cover the instrumented encoder before concatenation and decoder after stdout capture. They exclude child-process time.
- The input buffer count covers chunks pushed and the concatenated request. Output counts cover logical result containers and arrays produced by the field mapper, including each temporary pair. These are source-level allocations. Internal engine allocations, transient string buffers, native allocations and peak heap are outside those counts.
- Code size is the uninstrumented converter in UTF-8 bytes. Compilation measures creation of a V8 source text module without linking or execution. Plan generation includes checking the authenticated metadata and emitting the converter. The identical native binary requires no recompilation. Each mode records 11 plan and compile samples per batch.
- These are local measurements on two low-priority CPUs. Other workloads, scheduling, process startup, JIT and garbage collection contribute noise. Results are descriptive. No larger depth limit follows from this experiment. Boundary evidence is tracked separately under #2678 and #2600.

## Replay

From `research/vo2627/m7/transport`, use the pinned Node 22.24.0, Linux x86-64, Bash, util-linux, Python 3 and GNU tar. The default check reconciles the recorded evidence with M4. A fresh replay loads the two M4 Node tarballs from `../../m4/packages/{ordinary1,reviewed1}` or the matching directories under `PACKAGES`. It requires no npm download or Lean SDK. Node's VM module flag is used only by the measurement script.

```bash
bash run.sh check
bash run.sh replay
```

A fresh run must match the saved receipts, errors, frame digests, object counts, byte counts and visits. It prints new timing results separately.
