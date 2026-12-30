# M7 · Keep wrappers and retain the 128-level limit

**VO #2667 · #2677 and #2678 · 30 December 2026**

The [transport trial](transport/README.md) found no consistent installed advantage from folding away six record wrappers during Node conversion. The [320 paired observations](transport/results.md) showed identical wire bytes and logical visits. Fewer temporary field arrays did not consistently translate into faster calls. The experiment ended without a production change or a new ABI.

## Where the installed copies stop

The [boundary callers](boundary/) exercise the unmodified M4 packages through C11 and Node on Linux x86-64. The [growth fixture](growth/README.md) uses separately identified test components to add a branch after the input has been admitted. Both routes agreed.

| Branch shape | Reference with empty leaf | M4 with a natural-number leaf | First rejected step | Maximum input when Lean adds one step |
| --- | ---: | ---: | ---: | ---: |
| Direct array | 64 | 63 | 64 | 62 |
| Children wrapping an array | 42 | 42 | 43 | 41 |
| Entries wrapping key/value pairs | 32 | 31 | 32 | 30 |

Count value edges from root depth zero. The leaf's natural adds one edge. The first excess on each of twelve installed depth shapes was refused before Node started the runner. C reported a limit error for deep inputs and an invalid-value error for cycles. Cleanup, allocation failures and successful later calls were exercised on both authoring routes.

The shared 262,144-visit cap admitted 65,535 direct leaf children on an echo and 131,070 on the separate result-growth operation. The shared 16 MiB limit admitted 8,388,536 bytes of echoed UTF-8 text and 16,777,064 bytes of new text from an eight-byte request. The remaining bytes account for root storage and the allocation header.

**A value can also time out.** In the local Node pressure runs a 131,072-limb natural used about 512 KiB of limb data and still hit the runner's 15-second timeout. Recovery succeeded. Repeated conversion shifts make large naturals expensive. This timing is machine-dependent. The C sweep tests a moderate successful natural and one over the byte budget. It makes no claim about the maximum practical integer size.

The proposed 1,024-level limit remains a separate #2600 decision. These measurements establish no support at that depth and make no claim for the other hosts. M8 can keep the preserved transport. M6 live handles and edits remain independent.

## Replay

From `research/vo2627/m7`, run `bash run.sh check` for the recorded transport, boundary and output-growth evidence. For fresh measurements use `bash run.sh measure` with the M4 package pairs included in the combined ZIP. To also rebuild the typed growth components, use `bash run.sh full` in the complete checkout with the M4 toolchain. See the three experiment directories for the limits of each comparison. Pressure tests run disposable child processes with restricted stacks and disabled core dumps.
