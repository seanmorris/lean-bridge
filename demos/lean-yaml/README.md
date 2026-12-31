# YAML parsing with L4YAML

This demo runs [L4YAML 0.6.0](https://github.com/nasa-jpl/L4YAML/tree/122064d0c853be8d6c2f4cd255c6fcd67acc4ae8), a YAML parser written in Lean by other authors, on any document typed into the page. It is an independent experiment by Lean Bridge. It is not an L4YAML release, and its authors have not endorsed it.

## What the package exports

[Yaml.lean](Yaml.lean) wraps L4YAML's scanner, token parser, emitters, and Core schema rules in three functions. Each takes a YAML stream as text and returns a result or an error message.

| Function | Returns |
| --- | --- |
| `parse` | One typed value per document: null, boolean, integer, float, string, sequence, or mapping. The type is L4YAML's own `Schema.YamlType`. |
| `normalize` | The stream written back in block style by L4YAML's dumper. |
| `canonical` | The stream written by L4YAML's canonical emitter: one line per document, flow collections, every scalar in double quotes. |

`normalize` and `canonical` read their own text back with L4YAML's `parseYaml` and return an error if it does not parse, or if any document's scalar text, item order, or structure changed. Tags, anchors, and formatting are not compared.

## Limits the wrapper sets

| Limit | Value | Checked |
| --- | --- | --- |
| Input | 262,144 bytes, no NUL character | before scanning |
| Tokens | 4,096 | while scanning, with a step budget |
| Nesting | 32 levels of sequences and mappings | on the tokens before parsing, and on the result |
| Values after aliases are copied | 2,048 | before any alias is copied |
| Scalar text after aliases are copied | 262,144 bytes | before any alias is copied |

A block list can hold 2,046 items and a mapping 1,023 keys.

The limits were set from measurements of the package's second build, in Node 22.23.5, Chromium 151, Firefox 153, and WebKit 26.5. The package published here is the third build. It has the same wrapper and the same limits, runs on a shared runtime rebuilt with one more Lean patch, and calls `pow` where the second build multiplied. Numbers below say which build they are from:

- **Tokens and values bound the call stack, not the time.** L4YAML's alias and anchor functions (`resolveAliasesOrdered`, `stripAnchors`, `adaptForFlowContext`) and both writers make one nested call for each item of a collection. In a browser worker, the second build with its limits removed overflowed the stack on a single list above about 3,750 items in Chromium once the code was warmed up, above 6,250 in Firefox, and not at all up to 16,000 in WebKit. A mapping gave out above 3,250 keys in Chromium. The limits keep a collection near 2,000 items. The wrapper's own walks over a collection are loops. That overflow measurement has not been repeated on the third build. On the third build, seven documents at the limits each ran twelve times in one worker in each of the three browsers, and none failed.
- **A stack overflow cannot be retried.** After `RangeError: Maximum call stack size exceeded` (Firefox says "too much recursion"), every later call on the same runtime fails with "Component runtime is poisoned". The runtime has to be discarded. The page does that: [engine.mjs](engine.mjs) ends its worker after any call that fails or runs past the deadline, and the next call starts a new worker with a new runtime. A program that uses the package directly has to do the same, by loading the module again in a new worker or process.
- **Bytes.** On the third build, in one run of the browser check, a quarter of a megabyte of comment lines, or of one long scalar, takes 0.5 to 0.9 s for the three functions together the first time in Chromium, 0.8 to 2.1 s in Firefox, and 0.5 to 1.2 s in WebKit. The page ends a call after 3 s.
- **Nesting.** Lean Bridge copies a typed result at most 128 levels deep. A mapping level takes three of them, so `parse` failed at 42 levels of mappings.
- **Aliases are expanded.** The package returns plain values, so each alias becomes an equal copy of its anchor's value. A document whose alias points into its own anchor, such as `&a [*a]`, is refused: upstream's parser reports it as an undefined alias. L4YAML's parser copies an anchor's value into its anchor table each time a later anchor refers to it. Nine lines of nine nested aliases ask for 490,329,064 values. The wrapper replaces alias tokens with stand-in scalars before parsing, puts them back, measures the result, and only then calls L4YAML's `resolveAliasesOrdered`.

## What is different from L4YAML as released

- **The older parser.** 0.6.0 has two parsers. Its newer indexed one, which `parseYamlSafe` calls, rejects a block scalar that is followed by another key ("invalid implicit key") and accepts a tab as indentation. This package calls the older `TokenParser`, which reads those documents and rejects the tab.
- **Two carried dumper fixes.** [dump-keys.patch](../../integrations/l4yaml/dump-keys.patch), sent upstream as pull requests 750 and 753.
- **Browser adaptations**, applied by [stage.mjs](stage.mjs) to the 18 modules the wrapper imports: `lemma` is written out as `theorem`, and `yaml_spec` annotations and the JSON codecs for dump settings are removed, because the shared Wasm runtime has no Lean compiler. `Schema.parseFloat?` calls `Float.pow` as upstream wrote it, and the shared runtime supplies C's `pow`.

## A scanner loop proved equal to L4YAML's

L4YAML 0.6.0's `scanLoop` reads the state it passed to `scanNextToken` again when the input ends, and `scanNextToken` passes its state to helpers that answer `none` for "not mine". Both keep the old state alive during the call. The first token appended inside the call then cannot be written in place, and the runtime copies the whole token array. `scanValue` does the same for every mapping key: it reads the column from its original state after updating it. In a CPU profile of the first build, on a list of 1,020 items, 17% of the time was in the runtime's array copy and 19% in releasing references.

[Yaml.lean](Yaml.lean) has a loop, `Yaml.Loop.run`, that calls the same scanning functions and hands the state back with a flag, so nothing keeps the old one. `Loop.value` is `scanValue` with the two reads moved first.

- **Proved equal.** `Loop.run_eq` states that `Loop.run s fuel = L4YAML.Scanner.scanLoop s fuel` for every state and step budget, and `Loop.value_eq` that `Loop.value s = scanValue s`. `scanAll_eq` and `parseText_eq` carry that to `Scanner.scan` and to `parseYaml`, which the read-back check uses. The proofs are in the wrapper, so every build of the package checks them. Lean 4.32.2 accepts them against unmodified L4YAML 0.6.0 and against the staged sources, and they depend only on `propext`, `Classical.choice`, and `Quot.sound`.
- **What the proofs do not cover.** They are about the loop and one function. They say nothing new about L4YAML's other scanning functions, its parser, or its writers, which this package calls as they are. Three of those functions still copy the token array once per use: the ones for `?` keys, for block scalars, and for anchors. Within the limits that costs a few milliseconds.
- **Measured natively** (Lean's interpreter, scanner only):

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

## How Lean handles strings on 32-bit targets

Lean 4.32.2 ends the list that `String.toList` returns with an allocated object on 32-bit targets, where the empty list is a scalar ([lean4 issue 15530](https://github.com/leanprover/lean4/issues/15530), fixed in Lean 4.36.0). `String.ofList` then reads past the end of any list that shares its tail with such a list. WebAssembly is a 32-bit target.

- The shared runtime now uses Lean 4.37.1, which includes the fix. The earlier runtime used [lean4-4.32.2-wasm-string-list-nil.patch](../../patches/lean4-4.32.2-wasm-string-list-nil.patch).
- The wrapper avoids the affected conversion. It expands a `!!` tag with `(tag.drop 2).toString`. On the second build's runtime, which had no patch, upstream's idiom, `String.ofList (tag.toList.drop 2)`, returned `tag:yaml.org,2002:int` with a NUL character appended, so `!!int 3` came back as a string, and a later call ended with a memory fault. Upstream's idiom has not been tried in this package on the patched runtime.
- L4YAML 0.6.0 uses that idiom in `Output/Json.lean`, `Output/Events.lean`, and in `Output/Dump.lean` under the `preserve` scalar preference. This package holds neither `Json` nor `Events` and uses the default preference, so it does not reach those lines. `a: -1` returns `a: "-1"` with no fault.

The demo and guide share [scanner proof updates](../../integrations/l4yaml/scanner-proofs.mjs) for Lean 4.37.1. These change how the proofs reason about strings, not how the scanner reads YAML.

## What is not covered

- **`normalize` can change types.** The 0.6.0 dumper chooses quotes from the text alone: `true`, `false`, `null`, and `~` come back quoted, and a quoted number comes back unquoted. The read-back check compares text, not types. `parse` is not affected.
- **The scanner and the writer have separate proofs.** Lean checks the [wrapper’s scanner proofs](#a-scanner-loop-proved-equal-to-l4yamls) during the build. L4YAML’s `universal_roundtrip` theorem covers the canonical writer and parser. This build does not check that upstream theorem: its imports include `L4YAML.Surface.Node`, which requires the Lean compiler.
- **A local build.** The package came from Lean Bridge's local test engine. It is not an isolated release build and has no reproducibility record.

## Checks

```sh
node --test demos/lean-yaml/test.mjs
```

[expected.json](expected.json) holds what the wrapper returned natively (Lean 4.32.2) from L4YAML 0.6.0 sources without the browser changes, with the same two writer fixes. The 24 documents include this page's 11 samples, the adoption guide's ten documents in [scenario.mjs](scenario.mjs), and three documents of tags and scalar types. The test compares all three functions on each, 72 results in all.

The package returns all 72 exactly. That includes the float `6.02e23`. The second build read it one unit in the last place low, as 6.019999999999999e+23, because it multiplied where upstream calls `Float.pow`. The test pins upstream's bits for that number. It also checks each limit at and just past its value.

The page at its limits, in one browser at a time, after `npm run demos:site`:

```sh
node demos/lean-yaml/browser-limits.mjs chromium
```

It types seven documents at the limits into the page, twelve times each, then three just past them, and prints the times the page reports.

With its first limits (65,536 bytes, 64 levels, and 20,000 values), the wrapper's reading was compared with upstream's `parseYaml` on 44 documents: 31 gave the same values, 7 the same error, 4 were refused only by those limits, and 1 error was worded differently (an anchor on an alias). For the last one, nine levels of nested aliases, upstream gave no result within 90 seconds, so there was nothing to compare.

## Build

```sh
mkdir -p build
work=$(mktemp -d "$PWD/build/yaml.XXXXXXXX")
git init -q "$work/upstream"
git -C "$work/upstream" fetch --no-tags --depth=1 https://github.com/nasa-jpl/L4YAML.git 122064d0c853be8d6c2f4cd255c6fcd67acc4ae8
node demos/lean-yaml/stage.mjs "$work/upstream" "$work/source"
lean-bridge build --project "$work/source" --target npm --output "$work/release"
```

To refresh the bundle this site serves, package the build and bundle it. Set `LEAN_BRIDGE_RUNTIME_ROOT` to the directory with the shared `main.mjs` and `main.wasm` that the adoption guide's bundles were built from.

```sh
node scripts/build-component-npm-package.mjs \
  --bundle "$work/release/bundle" --runtime "$LEAN_BRIDGE_RUNTIME_ROOT" \
  --output "$work/release/packages/npm"
node demos/lean-yaml/bundle.mjs "$work"
```

The gallery's package scripts build the manifest's `demos` entries, not its library entries, so this folder has its own [bundling step](bundle.mjs). It installs both archives from `$work`, runs [example.mjs](example.mjs) against the installed package, and bundles it with the gallery's Vite settings. It writes nothing unless the shared runtime it produced is byte-identical to the one in `site-smgen/constraints/bundle/shared/`. When the runtime changes, rebuild the two guide bundles first.

The bundle is linked against the shared runtime the adoption guide already publishes, so the site serves it from the same place. Keep the [upstream notice and conditions](https://github.com/nasa-jpl/L4YAML/blob/122064d0c853be8d6c2f4cd255c6fcd67acc4ae8/LICENSE) with source and binary distributions.
