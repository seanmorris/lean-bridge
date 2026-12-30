# M2 · Closed Lean applications

**VO #2631 · 30 December 2026 · Experimental validator**

On Lean 4.37.1 the validator accepted 18 of the 23 original declarations as finite diagnostic graphs. It retained five refusals. Across the corpus and 18 extra declarations it checked 72 input and output sites, interned 56 distinct applications and found 40 strongly connected components, including nine recursive groups. Fifteen of the 41 declarations were refused. Eight separate compiler controls also failed as expected.

These numbers describe the experimental graph. The production M1 observations remain nine ordinary projections and six reviewed replays per profile. M2 emits no package, dictionary capability, host name or live View. The production depth limit stays at 128.

## Inspect the result

[The graph](evidence/diagnostic.json) contains the keys, separate use sites, aliases, edges, obligations, recursive groups and exact outcomes. [Compiler observations](evidence/compiler.json) and [the input record](evidence/inputs.json) preserve the source, Lean executable and compiled interface hashes. To open the graph in a browser, run `node render.mjs /tmp/vo2631-graph.html` and open that file. Select a declaration and an input or result. Each edge opens its target. The return arrow follows an edge back to an application already in the trail.

| Declaration | Reason for refusal | Evidence |
| --- | --- | --- |
| `Probe.ambiguous` | Two parent aliases | `Probe.Derived.mk.toBox` can name `Probe.A` or `Probe.B` |
| `Probe.hidden` | Hidden refinement | The first type argument contains `Option (Fin 3)` |
| `Probe.unchecked` | Missing input constructor | `Probe.CheckedNat` requires `Probe.accept` at this site |
| `Probe.nestedChecked` | Unsupported checked input | The array contains a checked record |
| `Probe.indexed` | Unsupported family | `Probe.Indexed` has a value index |

The original named and unnamed chains, mutual records, nested `Children Outline` and `Entries Tree` all close by reference. `NatChild` retains its `NatParent` subobject. `Box Tree` stores its argument. `Phantom Tree` authenticates the same argument but stores only `count`. `Cases.swapAliases` shows two uses of one pair key with opposite public argument spellings.

## How validation works

1. [compile.mjs](compile.mjs) checks the pinned executable and historical source digests. It builds [Portable](Portable.lean), [Corpus](../../vo2662/Corpus.lean) and [Cases](Cases.lean) in a fresh module directory. [Growth](Growth.lean) must fail the kernel's uniform parameter check before extraction.
2. [Extract.lean](Extract.lean) reads elaborated expressions and the environment's module and declaration metadata. Its closed fixture environment maps each compiled module to a package, with the Lean distribution pinned separately. The key includes the package, module, qualified declaration, resolved universes, arity and ordered arguments. The approved instance includes its entire constant application. Only admitted, safe, closed abbreviations are expanded. Public aliases are recorded separately, including nested uses.
3. Each complete tuple is reserved before walking its members. A repeated tuple becomes a reference. A new application of the same user type along a recursive path must descend into an existing argument. The compiler checks constructor results, projection metadata, field order, instantiated projection types, reduction on a constructed value, erased proof predicates and direct parents. The positive-count proof is erased while the selected input constructor is verified against its compiled type and pinned source.
4. [diagnose.mjs](diagnose.mjs) compares full tuples on digest hits and rejects a conflicting definition or argument edge. [graph.mjs](graph.mjs), contributed by Claude in `9bdd0b4` and formatted in `f341caf`, validates reachability, references and unguarded cycles, then computes obligations across all edges of each strongly connected component. The site checker follows a path to every forbidden requirement. A constructor choice on one input gives no authority to another. The separate host-value guard rejects active-path cycles and charges every occurrence of a shared subtree.
5. [verify.mjs](verify.mjs) compares saved evidence with the compiler output and regenerated graph. The [integration tests](diagnose.test.mjs) check the M1 aliases and selections, forged facts, ordering, repeated uses, growth and a forced digest collision. [The graph tests](graph.test.mjs) exercise deep graphs, growing work, malformed evidence, cycles and shared values.

## Scope and bounds

This is a closed fixture experiment. It authenticates a pinned source set and toolchain, without a general Lake package resolver. The universe subset for applications is zero. Natural parameters are admitted at designated sites as canonical literals up to 65,535. `Cases.EqBox String` uses the standard equality instance from the pinned declaration. Arbitrary reductions, proof arguments, index families and substituted instances are refused. The additional resource is a designated fixture type. Callback and resource flags cannot confer capabilities.

The compiler bounds argument nesting at 24, arity at 16, serialized key size at 65,536 bytes and each declaration at 128 nodes and 512 edges. Lean heartbeats and a 90-second subprocess timeout also bound extraction. The graph defaults are 4,096 nodes, 32,768 edges and 1,000,000 units of work. The input cycle guard has a separate work budget. Deeper production transport is outside this experiment.

## Reproduce

Keep the sibling M1 and #2662 directories in place. Run from this directory on Linux with Node 22.24.0, Bash, Python 3, util-linux and GNU coreutils. The offline check needs only the files in the archive. The full run additionally needs the pinned Linux x64 Lean 4.37.1 installation. The runner uses at most two CPUs at low priority.

```bash
bash run.sh check
bash run.sh full
```

Both commands verify the M1 snapshot and run the diagnostic tests. The full command compiles twice in separate temporary directories, checks each result against the saved facts and compares the compiler output and all three compiled interfaces byte for byte. It removes those temporary directories after the comparison. The offline checks establish internal consistency. Rebuilding with trusted tools verifies the compiler evidence independently.

M3 can now use these keys to check stable public bindings and independently authored review data. The unresolved parent choice stays a refusal until explicitly authorized.
