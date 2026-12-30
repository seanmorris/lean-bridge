# Installed copy boundaries

**VO #2678 · 30 December 2026**

Claude wrote the C and Node probes and measurement harness on `claude/vo2678-boundary`. Codex captured both routes independently for this handoff using the local M4 releases. The [ordinary](evidence/ordinary/boundary.json) and [reviewed](evidence/reviewed/boundary.json) records agree on all limits. Each installation passed 13,622 C assertions with 1,550 expected rejections and 1,134 JavaScript assertions with 43 expected rejections. The native arena ended empty. The counts include repeated assertions and recovery.

Both clients found the first excess for twelve depth shapes and four width cases. Each accepted recursive depth was followed by tests of one step too many, a 100,000-step value and a cycle. The C probe also failed each tracked allocation in turn. Input and output share a native visit and byte budget. JavaScript can validate an input that leaves insufficient budget for the native result. The measurements distinguish early validation from rejection in the native runner.

The [ordinary pressure report](evidence/ordinary/pressure.json) and [reviewed pressure report](evidence/reviewed/pressure.json) include C stack use, Node runner stack limits and large natural timings. The C caller used a pattern-filled alternate stack on one thread. The highest observed call watermark was 8,728 bytes on this build. These are observations for the tested compiler and environment. They do not establish minimum safe stack sizes on other systems. Stack samples and timings can change between runs. A runner timeout occurred on both routes at 131,072 limbs. A subsequent small call succeeded.

The unmodified `resultOnly` returns two copies of its argument when positive. A 4,096-limb argument produced 8,192 result limbs on both hosts. The [separate test component](../growth/README.md) covers a new recursive branch that pushes output past the limit. See the [combined decision](../README.md) for the reference-shape comparison and implications for #2600.

Use `bash run.sh check` here to verify the saved evidence. To repeat the installs, set `PACKAGES` to the directory containing the original M4 `ordinary1` and `reviewed1` archives and run `bash run.sh measure`. The combined ZIP also provides `bash ../run.sh measure`, which resolves that directory and runs the transport trial. Fresh measurements require Linux x86-64, pinned Node, npm, GCC, GNU tar, Bash, Python 3 and util-linux including `prlimit`. Timings and low-stack behavior vary. Child processes run with core dumps disabled.
