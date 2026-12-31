# Result growth at the existing limits

**VO #2678 · 30 December 2026**

On both routes, C11 and Node accepted the last result that fits. They refused the first excess, recovered immediately and preserved the C output sentinel. A forced allocation failure during a nested result also rolled back cleanly. [The caller results](evidence/results.jsonl) agree across builds.

| Lean operation | Largest successful input | Returned value | First rejected input |
| --- | ---: | ---: | ---: |
| Add one direct array branch | 62 steps | 63 steps | 63 steps |
| Add one Children branch | 41 steps | 42 steps | 42 steps |
| Add one Entries branch | 30 steps | 31 steps | 31 steps |
| Produce an array of zero-valued leaves | 131,070 | 131,070 leaves | 131,071 |
| Produce ASCII text from eight decimal digits | 16,777,064 | 16,777,064 bytes | 16,777,065 |

The installed tree leaf includes a natural number. A chain of `n` branches therefore reaches depth `2n + 1`, `3n + 1` or `4n + 1`. With root depth zero and limit 128, this explains the 63, 42 and 31 accepted steps. Reference trees with empty leaves can reach 64, 42 and 32.

The native budget is shared across input and output. A leaf request uses two visits. The response root and its array use two more. Each returned leaf and its natural use two, so 131,070 leaves use exactly 262,144 visits overall. For the string operation, two 48-byte roots, eight request bytes and one 48-byte output allocation header leave 16,777,064 of the original 16 MiB. These are limits for the measured Linux x86-64 carrier. They depend on shape, argument sizes and host layout.

## Isolation and replay

The original M4 operations preserve the input shapes. To force growth on output, [the fixture](Grow.lean) implements four additional behaviors in a disposable, separately identified test component. [The staging script](stage.mjs) first rebuilds the M4 package on each route and checks the original release, installed inventories and generated sources. It then redirects the four typed calls in scratch and compiles the new expressions with the same bounds, dispatch, validation and teardown. Its identity binds the original component and new source. These new semantics have no public or reviewed export approval.

The [ordinary](evidence/ordinary.json) and [reviewed](evidence/reviewed.json) test inventories bind the component, executable bytes and callers separately from the underlying M4 identities. The build removes the producer trees before [verifying](verify.mjs) and running the [C](consumer.c) and [Node](consumer.mjs) tests. The C result tracker excludes internal Lean allocations. This is local boundary evidence for #2600. No depth increase or other profile is qualified.

Run from `research/vo2627/m7/growth`. The first command checks the saved records. The second requires the full checkout and the M4 Linux toolchain.

```bash
bash run.sh check
bash run.sh build
```
