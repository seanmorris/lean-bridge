# M5 · Selected dictionary copies

**VO #2666 · #2629, #2632 and #2676 · 30 December 2026**

The installed fixture adds three checked dictionary operations to the 26 M4 copies. Two additional operations intentionally produce illegal results. The [ordinary](evidence/ordinary/results.json) and [reviewed](evidence/reviewed/results.json) routes have the same dictionary signature and separate package identities. Each route produced two byte-identical sets of archives from clean builds.

| Caller | Checks per installation | Expected failures | Evidence |
| --- | ---: | ---: | --- |
| [JavaScript](consumer.mjs) | 181 | 44 | No getter or proxy trap executed |
| [Strict TypeScript](consumer.mts) | 89 | 8 | Five additional compile-time refusals and execution of the emitted code |
| [C11](consumer.c) | 197 | 13 | Untouched output after failure and zero live output arena allocations |

Each of the four installations passed 467 assertions, including recovery checks. A separate [set of 89 controls](evidence/negative.json) refused unauthorized substitutions before dispatch. The [M4 legacy replay](../m4/evidence/legacy.json) remains the control for older packages. The existing eight dictionary integration tests also passed, including refusal of a v3 approval on v4.

## Scope of the selection

| Installed name | Declared Lean operation | Selected site on both input and output |
| --- | --- | --- |
| `hashTrees` | `Std.HashMap String Probe.Tree` | The whole argument and result, using the standard String instances |
| `entryTrees` | `Entries Probe.Tree` | The whole argument and result |
| `nestedTrees` | `Probe.Nested.Tree` | Only `Probe.Nested.Tree.branch.children` at each recursive occurrence |
| `badEntries` and `badNested` | Deliberate duplicate producers | Invalid result at the root or a second branch |
| `entries` and `nested` | Unselected M4 copies | No selection. Preserve pair order and repeated keys |

The [typed adapters](Dictionaries.lean) accept ordinary pair-backed carriers and reconstruct declared Lean values. Both directions check uniqueness. Hash input is checked before insertion. Entries constructed directly inside Lean receive the same checks on output. The nested walk follows the recursive storage edge, with a decreasing fuel argument in addition to the unchanged graph budgets of 128 levels, 262,144 visits and 16 MiB. No selection propagates to another operation just because it uses the same carrier.

[Inspect.lean](Inspect.lean) reuses the pinned compiler verifier in `integrations/dictionaries/Verify.lean` to compare full HashMap applications against the actual encoder, including universe arguments, equality and hashing. It checks the Entries module, declaration, constructor and its sole `Array (String × α)` field. It inspects both directions of each safe closed operation and resolves the actual branch constructor, argument name and return type. The original Lean controls reject a lookalike record, raw pairs, wrong key type and changed instances.

[The projection](projection.mjs) resolves [ten fresh compiler rows](evidence/facts.json) against the verified M3 applications, physical paths and recursive backedges. [The reviewed route](review.mjs) separately spells out the operations, applied instance expressions, type IDs, directions, adapters, policy and physical sites. Its canonical bytes must agree with the fresh [selection](evidence/dictionary.json). The underlying v5 IR remains a copy-only document.

## Calling the package

```js
import { entryTrees, entries } from "@vo/probe";

const leaf = { kind: "leaf", n: 2n ** 4096n };
const input = { pairs: [["2", leaf], ["10", leaf]] };
const copy = entryTrees(input);
copy.entries.map(([key]) => key);  // ["10", "2"]
copy.lookup("2");                 // { found: true, value: ... }
copy.lookup("missing");           // { found: false }
entries(input).pairs[0][0];       // "2"
```

Keys use exact Unicode scalar text, including empty strings, embedded NULs, prototype-like names and distinct normalized spellings. Canonical iteration uses scalar order. JavaScript object enumeration may reorder numeric names, so use `entries` for iteration. [The Node adapter](host.mjs) rejects proxies before reflection, malformed text, accessors, sparse tuples and invalid tree payloads. Its optional object has a null prototype. The host-only `dictionary` and `fromObject` helpers index already supplied values. Tagged lookup distinguishes absent keys, present null, undefined and optional values. Tree payloads use arbitrary-precision nonnegative bigint. These helpers grant no Lean capability. They preserve the supplied value references. Calls through Lean return detached copies.

The C header exposes the five additional `probe_*_graph` calls on the existing tree carriers. Negotiate the exact ABI and component identity first. Input storage belongs to the caller. On success the output contains ordered length-delimited key/value pairs and owns its copied graph. Clear only the root. Invalid key text returns status 1, allocation failure returns 3 and a rejected Lean conversion returns 4. Tracked allocations cover output arenas, excluding Lean internals.

[The YAML control](yaml.mjs) runs the existing parser and optional plain conversion against the original Wasm bundle. It preserves two document boundaries, a sequence key, tagged nodes, a prototype-like key and an exact large integer. A complex key rejects plain conversion and leaves the tagged result unchanged. The [recorded stream](evidence/yaml.json) encodes bigints explicitly for JSON. There is no inferred dictionary selection on YAML.

## Admission and replay

The independent [ordinary](evidence/ordinary/release.json) and [reviewed](evidence/reviewed/release.json) pins cover the compiler, sources, layout, projection, checked adapters, review, signatures, dispatch, installed inventory and native bytes. The [admission checks](admit.mjs) require that external release before unpacking, verify every installed file before compilation or import, resolve dictionary paths again and check the dispatch table. The pins are local and unsigned. Use a trusted checkout and a private install directory.

Run from `research/vo2627/m5` on Linux x86-64. The default check reconciles evidence through M5 using Bash, Python 3, util-linux, GNU coreutils and Node 22.24.0.

```bash
bash run.sh check
```

The replay ZIP contains the two pinned archive sets and original YAML controls. Installation also uses the pinned Node executable, npm 10.9.9, GNU tar, GCC 12.2 and a local TypeScript 5.9.3 installation. Set `TSC_JS` to the absolute path of `typescript/lib/tsc.js` when it is outside the checkout. Set `PACKAGES` to a directory containing `ordinary1` and `reviewed1` if the archives are elsewhere.

```bash
bash run.sh install
```

The full build requires the repository at this commit, the pinned Lean 4.37.1 toolchain, repository dependencies and the M4 native build tools. It runs the existing dictionary controls, rebuilds all four packages independently, removes each producer before installation, compares repeated builds, and verifies the consumer and negative reports. All modes run on at most two low-priority CPUs.

```bash
bash run.sh build
```

This evidence covers the isolated Linux Node and C copy fixture. It leaves production, releases and the other profiles unchanged. M6 owns live handles, edits and lifetime checks. M8 owns qualification across all profiles.
