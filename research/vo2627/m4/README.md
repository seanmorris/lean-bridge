# M4 · Installed copies with intact wrappers

**VO #2665 · #2674 and #2675 · 30 December 2026**

Both authoring routes produced the same [public signature](../m3/evidence/public-names.json) for 26 operations. Each route built twice in fresh directories. Within a route, both the C archive and the Node archive were identical byte for byte. All four builds passed the same three callers after deletion of the producer directories.

| Installed caller | Checks per install | Expected rejections | What ran |
| --- | ---: | ---: | --- |
| [Node JavaScript](consumer.mjs) | 821 | 89 | All 26 functions, including deep copies and malformed values |
| [Strict TypeScript](consumer.mts) | 485 | 44 | All 26 functions, declaration checks and execution of the compiled caller |
| [C11](consumer.c) | 696 | 80 | All 26 functions, output sentinels, allocation failures and recovery |

The [ordinary](evidence/ordinary/results.json) and [reviewed](evidence/reviewed/results.json) reports each record 2,002 checks and 213 expected rejections. These counts include repeated assertions and recovery calls. The [57 separate negative controls](evidence/negative.json) cover package admission, incompatible readers, altered runtime bytes, stale wire identities and invalid frames. No rejected package reached the dispatch callback. Claude wrote both Node callers independently from the declaration surface.

## Boundaries established by this run

- The [producer](build.mjs) recompiles the pinned Lean 4.37.1 fixture in each root. It requires matching M3 source receipts on all three profiles and a matching handwritten review on the reviewed route. The [lowering](lower.mjs) uses typed Lean construction and projection, including `Probe.accept` separately on each required input. No proof is reconstructed from a host field.
- The [measured native layout](evidence/ordinary/sizes.txt) records sizes, alignments and field offsets for 53 graph nodes. Named record wrappers, variant payloads, wrapped arrays, parent subobjects and phantom records are preserved. Recursive edges use indirection. The [C caller](consumer.c) passes valid addressable storage. Invalid tags, missing required children, cycles, over-budget lengths, failed constructors and allocation failures leave the output unchanged. The count of tracked output arena allocations returns to zero. This count excludes Lean runtime internals.
- The two alias names A and B share a key and remain independently selectable. Entries preserve ordered pairs with repeated keys, including embedded NULs. They acquire no dictionary behavior. Recursive types, mutual records, inherited parents, very large natural numbers, optional results and Unicode cross the boundary.
- The Node package uses the existing JavaScript declarations and validators, then invokes a private native [runner](pipe.c) once per synchronous call. [Node](runtime.mjs) checks the module and runner identity, then checks the runner file fingerprint before each call. The runner uses the same compiled Lean adapters as C. It transports values through a bounded binary frame with little-endian 32-bit tags, lengths and natural-number limbs. Process startup and transport costs are part of this experimental path. No browser or Wasm execution is claimed.
- The C package contains `include/probe.h`, graph headers and `lib/probe.o`. The single-threaded caller must successfully negotiate `probe_open(PROBE_ABI, PROBE_ID)` before dispatch. A failed negotiation revokes access until a successful one. Inputs borrow storage and results have a single owning root. Initialize the output to zero and clear it at the root. The C compiler links the packaged object with system libraries and needs no Lean SDK.
- This is a separate Linux x86-64 fixture ABI, `vo-closed-copy-v1`, using the existing recursive carrier version 8. The graph budgets remain 128 levels, 262,144 visits and 16 MiB. This evidence covers copied values only. There is no production package publication, depth increase, new ownership capability or support claim for other profiles.

## Admission and compatibility

The [ordinary](evidence/ordinary/release.json) and [reviewed](evidence/reviewed/release.json) release records are independent trust inputs to [the loader](admit.mjs). They pin the archives, installed inventories, source and toolchain evidence, v5 IR, review, binding map, generator plans, ABI, measured layout, runtime and generated artifacts. Route identities intentionally differ. Verify the archive before extraction and verify the installed inventory before compiling or executing a caller. Keep the approved record separate from the package being checked. The local hashes are unsigned. The experiment assumes a trusted checkout and a private install directory.

[The legacy replay](evidence/legacy.json) compared fresh ordinary and reviewed M1 C and npm archives against their existing digests. Both the old workflow and the new admission path ran the unchanged consumers. Per route, JavaScript reported 1,010 checks with 1,005 expected rejections, C reported 1,013 checks and strict TypeScript passed. The new path delegates legacy execution to the original loader and executes an additional compiled TypeScript copy check. Existing v3 and v4 readers refuse v5. The old receipt readers reject the new package format. No legacy surface is relabeled.

## Replay

From this directory, run the offline evidence check using Bash, Python 3, GNU coreutils, util-linux and Node 22.24.0 on Linux.

```bash
bash run.sh check
```

The downloadable replay ZIP also includes `packages/ordinary1` and `packages/reviewed1`. To install and execute those exact packages, use the pinned Linux x86-64 Node executable, npm 10.9.9, GCC 12.2, GNU tar and a local TypeScript 5.9.3 installation. Set `TSC_JS` to its absolute `lib/tsc.js` path if the module is outside the checkout. The Node binary digest must match the release record. No dependency download is needed.

```bash
bash run.sh install
```

For rebuilding, use the Git bundle with prerequisite commit `407abaf19be0058932e3e95365ab5f16056d6757`, the original repository dependencies, Lean 4.37.1 and the recorded native toolchain. The scripts use at most two low-priority CPUs. `build` recreates the four M4 packages and checks their consumers and mutations. `legacy` needs the original M1 environment, including the Lake and browser runtime roots described in the [M1 guide](../m1/README.md). Set `REPO` to the prepared Git checkout. `full` runs both. Rebuilding the legacy GMP dependencies takes several minutes.

```bash
bash run.sh build
bash run.sh legacy
bash run.sh full
```

**Next work** can use this preserved-copy baseline for dictionary selection under #2666, live Views under #2634 and the independent transport evaluation under #2667.
