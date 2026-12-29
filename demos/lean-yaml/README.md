# YAML parsing with L4YAML

This demo runs [L4YAML 0.7.0](https://github.com/nasa-jpl/L4YAML/tree/d5cf364dd623863b4c4ccae06bb6753e2c12df72), a YAML parser written in Lean, on documents typed into the page. Lean Bridge maintains this independent experiment without upstream endorsement.

## What the package exports

[Yaml.lean](Yaml.lean) wraps L4YAML's scanner, token parser, emitters, and Core schema rules in three functions. Each takes a YAML stream as text and returns a result or an error message.

| Function | Returns |
| --- | --- |
| `parse` | One typed value per document: null, boolean, integer, float, string, sequence, or mapping. The type is L4YAML's own `Schema.YamlType`. |
| `normalize` | The stream written back in block style by L4YAML's dumper. |
| `canonical` | The stream written by L4YAML's canonical emitter: one line per document, flow collections, every scalar in double quotes. |

`normalize` and `canonical` read their own text back with L4YAML's `parseYaml` and return an error if it does not parse, or if any document's scalar text, item order, or structure changed. Tags, anchors, and formatting are not compared.

## Plain values and live Views

The demo's `runtime.mjs` adds `parsePlain(input)`. It returns `{ ok: documents }` or
`{ error: message }`. Each document is a null-prototype object, an array, or a scalar.
Integers are `bigint`. The usual JavaScript floating-point values preserve negative
zero, infinities and NaN. Scalar keys keep their exact spelling, including
`__proto__`. Check keys with `Object.hasOwn`. For duplicate or collection keys,
use `parse` and inspect the ordered pairs.

The optional owned package keeps a stream in Lean. The Live View tab loads it on
demand in the worker. It passes a replacement document back to Lean, snapshots
both versions and disposes their owners before posting the display text.

```js
import bindings from "@lean-bridge/yaml-views";
import { yamlViews } from "./views/api.mjs";

const views = yamlViews(bindings);
const result = views.parse("tasks: [lint, test]\n");
try {
  const tasks = result.unwrap().at(0).get("tasks");
  const edited = tasks.withIndex(0, tasks.at(1));
  try {
    console.log(tasks.at(0).snapshot());  // { kind: "str", s: "lint" }
    console.log(edited.at(0).snapshot()); // { kind: "str", s: "test" }
  } finally {
    edited.dispose();
  }
} finally {
  result.dispose();
}
```

`unwrap()` throws on a parse error. It borrows the sequence of documents.
`at`, `keyAt`, `get` and `entries` borrow children from the same owner. An absent
entry yields `undefined`. Use `retain()` to keep an independent owner. Dispose
each retained or edited root. `withKey` and `withIndex` require a live replacement
from the same instance. Invalid edits leave the original unchanged.

For an independent build, stage the companion with
`node demos/lean-yaml/views/stage.mjs L4YAML_CHECKOUT WORK/source`. Build
that project for npm into `WORK/release`, then run
`node demos/lean-yaml/bundle.mjs WORK --views`. The bundler verifies the
receipt, installs the archives offline without lifecycle scripts, runs the
installed checks and compares the shared runtime bytes before writing assets.

To measure composition, install both component archives and their matching
runtime into one empty Node project. Copy `views/api.mjs` and
`views/benchmark.mjs` beside its package manifest and run
`node --expose-gc benchmark.mjs`. It alternates order after eight warmups and
records 31 samples per operation. The heap delta includes retained JS state and
measurement storage. It cannot establish a leak or bound Lean allocations.

### Experimental dynamic lookup

To compare against an in-memory change to the pinned Emscripten 6.0.6
loader, copy `views/installed.mjs` and `views/lookup-trial.mjs` into that
same project. With Node 22.24.0, run the baseline and both sides of the
comparison in fresh processes.

```sh
node installed.mjs
node --import ./lookup-trial.mjs installed.mjs
node --import ./lookup-trial.mjs --expose-gc benchmark.mjs > trial-before.json
node --expose-gc benchmark.mjs > baseline.json
node --import ./lookup-trial.mjs --expose-gc benchmark.mjs > trial-after.json
```

The measured loader enumerates all exported symbols on each dynamic lookup.
The trial preserves the enumerable own-property and stub checks. It computes
the symbol index only when registering a function for the first time. There
is no persistent address cache. A different loader digest stops the trial.

Keep trial results separate from installed qualification. The hook modifies
one module in memory for that process. Package archives, runtime files,
published gallery assets and engine pins stay unchanged. Shipping a loader
change requires a source-level SDK fix, rebuilt runtimes and qualification
of dynamic loading, shared heaps, callbacks and threaded workers.

## Limits the wrapper sets

| Limit | Value | Checked |
| --- | --- | --- |
| Input | 262,144 bytes, no NUL character | before scanning |
| Tokens | 4,096 | while scanning, with a step budget |
| Nesting | 32 levels of sequences and mappings | on the tokens before parsing, and on the result |
| Values after aliases are copied | 2,048 | before any alias is copied |
| Scalar text after aliases are copied | 262,144 bytes | before any alias is copied |

A block list can hold 2,046 items and a mapping 1,023 keys.

The limits come from measurements on L4YAML 0.6.0 with Node 22.23.5, Chromium 151, Firefox 153 and WebKit 26.5. The build numbers, timings and overflow thresholds below refer to that earlier release. The 0.7.0 package keeps the same limits.

- **Tokens and values bound the call stack, not the time.** L4YAML's alias and anchor functions (`resolveAliasesOrdered`, `stripAnchors`, `adaptForFlowContext`) and both writers make one nested call for each item of a collection. In a browser worker, the second build with its limits removed overflowed the stack on a single list above about 3,750 items in Chromium once the code was warmed up, above 6,250 in Firefox, and not at all up to 16,000 in WebKit. A mapping gave out above 3,250 keys in Chromium. The limits keep a collection near 2,000 items. The wrapper's own walks over a collection are loops. That overflow measurement has not been repeated on the third build. On the third build, seven documents at the limits each ran twelve times in one worker in each of the three browsers, and none failed.
- **A stack overflow cannot be retried.** After `RangeError: Maximum call stack size exceeded` (Firefox says "too much recursion"), every later call on the same runtime fails with "Component runtime is poisoned". The runtime has to be discarded. The page does that: [engine.mjs](engine.mjs) ends its worker after any call that fails or runs past the deadline, and the next call starts a new worker with a new runtime. A program that uses the package directly has to do the same, by loading the module again in a new worker or process.
- **Bytes.** On the third build, in one run of the browser check, a quarter of a megabyte of comment lines, or of one long scalar, takes 0.5 to 0.9 s for the three functions together the first time in Chromium, 0.8 to 2.1 s in Firefox, and 0.5 to 1.2 s in WebKit. The page ends a call after 3 s.
- **Nesting.** Lean Bridge copies a typed result at most 128 levels deep. A mapping level takes three of them, so `parse` failed at 42 levels of mappings.
- **Aliases are expanded.** The package returns plain values, so each alias becomes an equal copy of its anchor's value. A document whose alias points into its own anchor, such as `&a [*a]`, is refused: upstream's parser reports it as an undefined alias. L4YAML's parser copies an anchor's value into its anchor table each time a later anchor refers to it. Nine lines of nine nested aliases ask for 490,329,064 values. The wrapper replaces alias tokens with stand-in scalars before parsing, puts them back, measures the result, and only then calls L4YAML's `resolveAliasesOrdered`.

## What is different from L4YAML as released

- The bounded stream reader uses `TokenParser` and calls the upstream `Schema.scalarType` resolver directly. The [guide pilot](../../integrations/l4yaml/README.md) uses the indexed single-document parser.
- The two [mapping key fixes](../../integrations/l4yaml/README.md#carried-dumper-fixes) are the original diffs from pull requests 750 and 753.
- [Browser staging](../../integrations/l4yaml/stage-source.mjs) selects 21 upstream modules, converts public imports to ordinary imports, expands `lemma` to `theorem` and omits documentation attributes and unused JSON codecs. The shared runtime supplies C’s `pow` for upstream’s `Float.pow`.

## A scanner loop proved equal to L4YAML's

L4YAML 0.6.0's `scanLoop` reads the state it passed to `scanNextToken` again when the input ends, and `scanNextToken` passes its state to helpers that answer `none` for "not mine". Both keep the old state alive during the call. The first token appended inside the call then cannot be written in place, and the runtime copies the whole token array. `scanValue` does the same for every mapping key: it reads the column from its original state after updating it. In a CPU profile of the first build, on a list of 1,020 items, 17% of the time was in the runtime's array copy and 19% in releasing references.

[Yaml.lean](Yaml.lean) has a loop, `Yaml.Loop.run`, that calls the same scanning functions and hands the state back with a flag, so nothing keeps the old one. `Loop.value` is `scanValue` with the two reads moved first.

- **Proved equal.** `Loop.run_eq` and `Loop.value_eq` prove equality with upstream’s scanner loop and value scan. `scanAll_eq` and `parseText_eq` extend that result to `Scanner.scan` and `TokenParser.parseYaml`. Lean 4.37.1 checked the proofs against both native and browser sources. They depend only on `propext`, `Classical.choice` and `Quot.sound`.
- **What the proofs do not cover.** They are about the loop and one function. They say nothing new about L4YAML's other scanning functions, its parser, or its writers, which this package calls as they are. Three of those functions still copy the token array once per use: the ones for `?` keys, for block scalars, and for anchors. Within the limits that costs a few milliseconds.
- **Historical timings on 0.6.0** (Lean's interpreter, scanner only)

| Document | L4YAML's loop | This loop |
| --- | --- | --- |
| List of 4,000 items | 711 ms | 350 ms |
| List of 16,000 items | 11,439 ms | 1,245 ms |
| Mapping of 8,000 keys | 2,171 ms with the loop alone | 1,077 ms with `Loop.value` |

- **Measured in the package** (Node 22.23.5, after warming up, median of 15 calls). The first table is the first and second builds:

| Document | `parse` | `normalize` | `canonical` |
| --- | --- | --- | --- |
| List of 1,020 items, first build | 37 ms | 62 to 75 ms | 46 to 52 ms |
| List of 1,020 items, second build | 14 ms | 17 ms | 14 ms |
| List of 2,046 items | 26 ms | 36 ms | 27 ms |
| Mapping of 1,023 keys | 24 ms | 26 ms | 24 ms |
| 97 nested jobs, 4,087 tokens | 22 ms | 26 ms | 21 ms |
| One literal block of 256 KiB | 72 ms | 141 ms | 122 ms |

  The third build, two runs of the same measurement on three of those documents:

| Document | `parse` | `normalize` | `canonical` |
| --- | --- | --- | --- |
| List of 1,020 items | 15 to 16 ms | 19 to 20 ms | 17 ms |
| List of 2,046 items | 28 to 29 ms | 35 to 36 ms | 28 ms |
| Mapping of 1,023 keys | 27 to 28 ms | 30 to 32 ms | 27 to 30 ms |

- **Measured in browsers, second build**, in a worker, on documents at the limits, the three functions together: the first call takes 0.3 to 0.9 s in Chromium, 0.2 to 1.8 s in Firefox, and 0.6 to 1.4 s in WebKit. After the same document has run twelve times it takes 0.04 to 0.4 s in Chromium and WebKit, and 0.2 to 1.7 s in Firefox.
- **Measured in browsers, third build**, on the page, with [browser-limits.mjs](browser-limits.mjs): seven documents at the limits, each in a worker that had parsed only the page's sample, one run in each browser on one core. The slowest was the scalar of 262,144 bytes. Its first run took 0.9 s in Chromium, 2.1 s in Firefox, and 1.2 s in WebKit, and its twelfth 0.5 s, 1.9 s, and 0.8 s. A list of 2,046 items took 0.6 s the first time in each browser. The twelfth time it took 0.1 s in Chromium and WebKit and 0.6 s in Firefox.

## Historical 32-bit string issue

Lean 4.32.2 ends the list that `String.toList` returns with an allocated object on 32-bit targets, where the empty list is a scalar ([lean4 issue 15530](https://github.com/leanprover/lean4/issues/15530), fixed in Lean 4.36.0). `String.ofList` then reads past the end of any list that shares its tail with such a list. WebAssembly is a 32-bit target.

- The shared runtime now uses Lean 4.37.1, which includes the fix. The earlier runtime used [lean4-4.32.2-wasm-string-list-nil.patch](../../patches/lean4-4.32.2-wasm-string-list-nil.patch).
- The 0.6.0 wrapper used `(tag.drop 2).toString` as a workaround for a trailing NUL when expanding `!!` tags. With Lean 4.37.1 the wrapper delegates tag handling to the upstream resolver.

The demo and guide share [scanner proof updates](../../integrations/l4yaml/scanner-proofs.mjs) for Lean 4.37.1. These change how the proofs reason about strings, not how the scanner reads YAML.

## What is not covered

- **Scalar fidelity.** The guard compares raw content after the first parse. It cannot detect a change in type or an incorrect first parse. The [known block scalar limitations](../../integrations/l4yaml/README.md#round-trip-guard) apply here too.
- **The scanner and the writer have separate proofs.** Lean checks the [wrapper’s scanner proofs](#a-scanner-loop-proved-equal-to-l4yamls) during the build. L4YAML’s `universal_roundtrip` theorem covers the canonical writer and parser. This build does not check that upstream theorem: its imports include `L4YAML.Surface.Node`, which requires the Lean compiler.
- **A local build.** The package came from Lean Bridge's local test engine. It is not an isolated release build and has no reproducibility record.

## Checks

```sh
node --test demos/lean-yaml/test.mjs
node demos/lean-yaml/browser-parity.mjs
```

[expected.json](expected.json) captures the [native wrapper results](Expect.lean) from Lean 4.37.1 and L4YAML 0.7.0 with the two writer fixes and no browser transformations. The 24 inputs include 11 demo samples, ten [guide inputs](scenario.mjs) and three documents of tags and scalar types. The test compares all three functions, 72 results in all. Chromium 151, Firefox 153 and WebKit 26.5 each matched all 72.

The package returns all 72 exactly. That includes the float `6.02e23`. The second build read it one unit in the last place low, as 6.019999999999999e+23, because it multiplied where upstream calls `Float.pow`. The test pins upstream's bits for that number. It also checks each limit at and just past its value.

The page at its limits, in one browser at a time, after `npm run demos:site`:

```sh
node demos/lean-yaml/browser-limits.mjs chromium
```

It types seven documents at the limits into the page, twelve times each, then three just past them, and prints the times the page reports.

Before the limits were added, the wrapper's reading was compared with upstream's `parseYaml` on 44 documents: 31 gave the same values, 7 the same error, 4 were refused only by the limits, and 1 error was worded differently (an anchor on an alias).

## Build

```sh
mkdir -p build
work=$(mktemp -d "$PWD/build/yaml.XXXXXXXX")
git init -q "$work/upstream"
git -C "$work/upstream" fetch --no-tags --depth=1 https://github.com/nasa-jpl/L4YAML.git d5cf364dd623863b4c4ccae06bb6753e2c12df72
node demos/lean-yaml/stage.mjs "$work/upstream" "$work/source"
lean-bridge build --project "$work/source" --target npm --output "$work/release"
```

For an independent native comparison, stage a second project and pass one YAML file per argument to the reference program. It prints one JSON object per document stream.

```sh
node demos/lean-yaml/stage.mjs "$work/upstream" "$work/native" --native
lake -d "$work/native" build Yaml
reference="$PWD/demos/lean-yaml/Expect.lean"
printf 'n: 6.02e23\n' > "$work/input.yaml"
(cd "$work/native" && lake env lean --run "$reference" "$work/input.yaml")
```

To refresh the bundle this site serves, package the build and bundle it. Set `LEAN_BRIDGE_RUNTIME_ROOT` to the directory with the shared `main.mjs` and `main.wasm` that the adoption guide's bundles were built from.

```sh
node scripts/build-component-npm-package.mjs \
  --bundle "$work/release/bundle" --runtime "$LEAN_BRIDGE_RUNTIME_ROOT" \
  --output "$work/release/packages/npm"
node demos/lean-yaml/bundle.mjs "$work"
```

The gallery's package scripts build the manifest's `demos` entries, not its library entries, so this folder has its own [bundling step](bundle.mjs). It installs both archives from `$work`, runs [example.mjs](example.mjs) against the installed package, and bundles it with the gallery's Vite settings. It writes nothing unless the shared runtime it produced is byte-identical to the one in `site-smgen/constraints/bundle/shared/`. When the runtime changes, rebuild the two guide bundles first.

The bundle is linked against the shared runtime the adoption guide already publishes, so the site serves it from the same place. Keep the [upstream notice and conditions](https://github.com/nasa-jpl/L4YAML/blob/d5cf364dd623863b4c4ccae06bb6753e2c12df72/LICENSE) with source and binary distributions.
