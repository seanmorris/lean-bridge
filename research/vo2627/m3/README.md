# M3 · Public names and reviewed Binding IR

**VO #2664 · #2672 and #2673 · 30 December 2026**

The ordinary Lean route and the independently authored review produce the same 172,330-byte [experimental v5 document](evidence/api.binding-ir.v5.json). Its SHA-256 is `bf544d7cf5367c15da4f8360b303c45f5a6aa67b75851997268720eaec117ea7`. It covers 26 of the 41 corpus and control declarations, 56 parameter and result positions, 43 reachable closed keys, 27 public type bindings and 468 paths including nested and recursive occurrences. The other 15 declarations retain their [M2 refusals](../m2/evidence/diagnostic.json).

| Source check | Matching contexts across both routes | Refusal |
| --- | ---: | --- |
| Published spellings and generated defaults | 16 of 17 | Rust reserves `box` |
| [Pinned `echoBox` selection](echoBox.json) | 16 of 17 | Perl derives its export from the original Lean declaration |
| Use `echoBox` for Rust and defaults elsewhere | 17 of 17 | None |

[Per-profile results](evidence/profiles.json) list the emitted text digests. [Public names](evidence/public-names.json) list each binding with the key or declaration digest that an override must match. [Host symbols](evidence/symbols.json) use the defaults where accepted and the approved test spelling for Rust. The [source receipts](evidence/receipts.json) include both routes for each accepted profile and spelling.

## Public names

[Binding map v1](bindings.mjs) uses the entire M2 application tuple for identity. A generated ID is `lean:Closed.T` followed by the complete key digest. The default public name joins the short declaration name with recursively rendered type arguments, decimal natural values and instance heads. Keep the first 32 ASCII alphanumeric characters, or `Application` for an empty stem. Append `X` and the first 12 lowercase hex digits of SHA-256 over UTF-8 `lean-bridge/closed-name/v1`, a zero byte and the canonical key. The suffix is a display aid. Every lookup checks the full identity.

For example, `Probe.A`, `Probe.B` and `BoxNatX147a015d954d` use one key for `Probe.Box Nat`. The public bindings stay distinct. A repeated argument keeps its position even when two positions use that key in opposite orders. `Probe.NatChild` retains `Probe.NatParent`. The ambiguous parent of `Probe.Derived` still fails with both candidates. A valid override names a function or an unnamed application, supplies its expected digest and chooses a portable spelling. Published type aliases remain locked. No override grants a capability.

Claude contributed the [host checks](host-names.mjs) and [adversarial cases](host-names.test.mjs). They resolve the namespaces, case conversions, escaping, keyword rules, length bounds and generated helpers used by the 17 fixture contexts. [Operation checks](symbols.mjs) compare each spelling with the function models, TypeScript declarations, WIT signatures or C layout roots that the actual generator returns. Perl retains `box` even when the native layout uses `echo_box`. Preflight therefore refuses a changed Perl function name before generation. The C check reports both sites for `readUrl` and `read_url`. WIT uses `alias-nat-chain` when `nat-chain` already names a function. Where helper generation depends on information outside the public name table, the check conservatively reserves the helper. Fields, local variables and package coordinates still depend on the actual generator.

## Admission and scope

1. [The ordinary projection](ordinary.mjs) selects verified M2 exports and closes their definitions over all storage, provenance and parent edges. [The handwritten review](review.mjs) describes the same declarations from source without reading the compiler output.
2. [The v5 reader](contract.mjs) checks the [strict schema](binding-ir-closed.schema.json), canonical bytes, tuple digests and graph closure. Only `authority(...).verify(...)` grants admission. It reconstructs the expected tables from independently pinned Lean facts, export choices and overrides, then compares the entire candidate. A structurally valid document alone supplies no authority.
3. [Package preflight](gate.mjs) checks the route and every public spelling before invoking a generator. A saved receipt binds the v5 schema, input record, IR, review, binding map, host symbols, projected signatures, generator identity and output strings. Replay checks its input section before generation and regenerates all output digests. These local receipts carry no runtime authorization.
4. [The source projection](surface.mjs) builds a temporary in-memory input for the existing v3 generators. It preserves record fields, case order, alias positions, erased proof labels and the checked constructor on each input. The v5 document remains the sole reviewed contract for this experiment. Existing v3 and v4 readers reject it. The legacy tests revalidate all 20 copied v3 and four owned v4 snapshots byte for byte and compare the previously accepted native and component signatures with the projection.

This experiment uses a fixed Lean 4.37.1 fixture environment. The profile check covers generator output strings, including value models and metadata where a generator returns those. It does not compile or execute host callers. Several contexts share an entry point. No production loader, package, ABI, CI workflow or public site changed. The results establish no dictionary semantics, live handles, borrowing, ownership changes or transport optimization.

## Replay

Run from this directory on Linux with Bash, Node 22.24.0, Python 3, GNU coreutils, diffutils and util-linux. The scripts use at most two CPUs at reduced priority. The offline archive includes the sibling #2662, M1 and M2 evidence.

```bash
bash run.sh check
```

The offline path checks the manifests, replays the saved graph and independent review, rebuilds the canonical document and host names, and checks all 32 receipt pairs and both refusals. It uses no network or compiler.

For a full replay, use the M3 Git branch with repository dependencies available, including Ajv 8, and the pinned Lean 4.37.1 toolchain. The local Git bundle uses `407abaf19be0058932e3e95365ab5f16056d6757` as its prerequisite. Run in a checkout containing the original `src`, `docs/type-surface.v1.json` and the research directories.

```bash
bash run.sh full
```

Full replay verifies the original #2662 generator probes, the legacy readers, forged reviews and altered receipts. It compiles twice in fresh roots, compares the compiler outputs and interfaces, then compiles a third variant with reversed imports, reversed traversal and another equivalent alias. The variant must preserve the canonical bytes. The two clean routes rerun the entire [source matrix](matrix.mjs) and compare every evidence file with this snapshot.

**Next is M4 under #2665.** It requires installed offline copies, intact wrappers, receipt and layout checks, and execution and recovery tests in Node JavaScript, strict TypeScript and C11.
