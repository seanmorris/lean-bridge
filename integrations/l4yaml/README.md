# L4YAML compatibility pilot

This independent experiment uses [L4YAML 0.7.0](https://github.com/nasa-jpl/L4YAML/tree/d5cf364dd623863b4c4ccae06bb6753e2c12df72) with Lean Bridge’s Lean 4.37.1 toolchain. The upstream release targets Lean 4.36.0. The experiment has no upstream endorsement.

All builds apply [proof updates](scanner-proofs.mjs) in three scanner modules for the public string equations in Lean 4.37.1. The statements and parser code stay unchanged. The native and browser packages also apply the two [carried dumper fixes](#carried-dumper-fixes). The comparison tree keeps the original dumper.

The [upstream FFI](https://github.com/nasa-jpl/L4YAML/blob/d5cf364dd623863b4c4ccae06bb6753e2c12df72/L4YAML/FFI/FFI.lean) exports Lean functions for a C shim and language bindings. It keeps document and value handles for traversal. The [pilot](Pilot.lean) takes one string and returns a copied dump or an error string. It reports an error when that text does not read back with the same scalar text, item order, and structure. Consumers do not own a parse tree or release any handles.

## What the wrapper changes

The direct probe below still rejects the upstream safe entry point. We keep the implementation check in place.

The pilot uses the [indexed single-document API](https://github.com/nasa-jpl/L4YAML/blob/d5cf364dd623863b4c4ccae06bb6753e2c12df72/L4YAML/Parser/IndexedComposition.lean#L128) on a fixed, trusted corpus. It does **not** enforce the safe API's resource limits. Do not use this example for untrusted documents.

The [direct probe](probe.mjs) gives the upstream `L4YAML.FFI.parseSingleSafe` declaration and its import closure to the native metadata extractor. It also returns `unreviewed-implementation`. This is a body rejection, not evidence that the recursive result type itself is unsupported.

## Carried dumper fixes

In 0.7.0 the writer can change the meaning of a collection or multiline scalar used as a mapping key. For example, these inputs and outputs use JSON string notation.

```text
input     "? - a\n  - b\n: pair\n"
upstream  "- a\n- b: pair"                  a two-item sequence
pilot     "[a, b]: pair"

input     "? |\n  line1\n  line2\n: v\n"
upstream  "|\n  line1\n  line2\n: v"
pilot     "\"line1\\nline2\\n\": v"
```

The pilot uses the original diffs from two upstream pull requests.

- [#750](https://github.com/nasa-jpl/L4YAML/pull/750) ([diff](750.patch)) puts collection keys in flow style and quotes scalar keys containing a line break.
- [#753](https://github.com/nasa-jpl/L4YAML/pull/753) ([diff](753.patch)) adds a space after alias keys. Otherwise the colon becomes part of the anchor name. The parser resolves aliases, so this case needs a hand-built value.

Both diffs were recorded against `6201a990` using the heads `16fdc28d` and `91dc82d6`, respectively. They replace the hand port for 0.6.0. Review the pair together on the next upgrade.

[Staging](stage-source.mjs) checks the hashes of both diffs and the input and output files. It matches context at a fixed offset of 54 lines and combines both edits to the same block key expression. The Oracle tree omits both diffs.

[backport.json](backport.json) records seven documents and seven hand-built values, each with the upstream result and the pilot result. [backport-check.mjs](backport-check.mjs) keeps them apart from the existing controls:

- The reference tree must still return each recorded upstream result. A different result means the pin moved and the patch needs review.
- The pilot tree must return each recorded pilot result. A second `normalize` of an accepted text must return the same text.
- On the 12 fixtures and the guide's ten documents, the pilot must return exactly what upstream returns.

In the native run, six documents and six hand-built values differed by design. All 22 controls matched the direct upstream results in [reference.json](reference.json).

## Round-trip guard

`Pilot.normalize` parses its own output before returning it. If the text fails to parse, or its scalar text, item order, or structure changes when it is read back, the caller gets an error string and no document.

Upstream’s [Emit.contentEq](https://github.com/nasa-jpl/L4YAML/blob/d5cf364dd623863b4c4ccae06bb6753e2c12df72/L4YAML/Output/Emitter.lean#L168) compares scalar text, the order of items and pairs, and alias names. It ignores scalar style, tags and anchors. The guard cannot verify resolved types or recover information lost on the first parse.

One known limitation is [block chomping](https://yaml.org/spec/1.2.2/#8112-block-chomping-indicator). In 0.7.0, `"|\n\n"` gives one line break when it should give the empty string, and `">+\n\n"` loses the line break it should keep. The writer can also change trailing newlines. The two mapping key patches do not fix those cases.

## Reproduce the experiment

Start at the Lean Bridge repository root with the pinned Lean and Lake on PATH. Use a fresh directory for each run. The staging script reads Git objects at the exact revision, copies the upstream LICENSE unchanged, and selects the imported modules instead of building the documentation, proof census, or optional LeanCopilot tools.

```sh
mkdir -p build
work=$(mktemp -d "$PWD/build/yaml.XXXXXXXX")
git init -q "$work/upstream"
git -C "$work/upstream" fetch --no-tags --depth=1 https://github.com/nasa-jpl/L4YAML.git d5cf364dd623863b4c4ccae06bb6753e2c12df72
node integrations/l4yaml/stage.mjs "$work/upstream" "$work/source"
node integrations/l4yaml/stage.mjs "$work/upstream" "$work/oracle" --oracle
lake -d "$work/oracle" build +L4YAML.FFI.FFI
node integrations/l4yaml/probe.mjs "$work/oracle"
node integrations/l4yaml/check.mjs "$work/oracle"
lake -d "$work/source" build Pilot
node integrations/l4yaml/backport-check.mjs "$work/oracle" "$work/source"
```

[Oracle.lean](Oracle.lean) runs both upstream APIs without importing the bridge wrapper. The [12 fixtures](cases.json) include anchors, a block scalar, Unicode, malformed escapes, an undefined alias, and a multi-document stream. Seven inputs succeeded and five were rejected. Both upstream functions produced identical results on those inputs. This does not establish that they agree on other documents.

Staging selected 50 upstream modules for the native pilot and 54 for the comparison. Building the selected imports checks their proofs. It leaves the full upstream proof suite, C shim, Python extension and Rust bindings outside this experiment.

Keep the [upstream notice and conditions](https://github.com/nasa-jpl/L4YAML/blob/d5cf364dd623863b4c4ccae06bb6753e2c12df72/LICENSE) with source and binary distributions. The upstream file includes its own terms and an Apache 2.0 reference. This local pilot does not authorize publication.

## Build the browser example

The [adoption guide](../../docs/concepts/adoption.md#try-l4yaml) uses the
same wrapper. Its buttons select ten inputs from
[scenarios.mjs](../../site-smgen/l4yaml/scenarios.mjs). The page passes the selected string to the
installed npm package. It never reads YAML from a URL, textarea, or upload.

The browser shares a Lean runtime with no compiler. Upstream compiler and Std initializers are outside the runtime’s import list. [Browser staging](stage-source.mjs) keeps that list unchanged.

- It turns public module imports into ordinary imports so the generated initializer uses the shared `initialize_Init` entry point.
- It expands the project's `lemma` shorthand to `theorem` and removes
  `yaml_spec` annotations. This drops the modules that register the
  macro and documentation attributes. The proofs still have to compile.
- It omits the JSON encoders and decoders for optional dump settings.
- [BrowserIndexes.lean](BrowserIndexes.lean) uses the array operations that upstream’s `DeclaredIndex.contains_eq_any` and `AnchorIndex.find?_eq` relate to hash lookups. Native builds keep the hash indexes. The array searches can take linear time.

The browser pilot uses 47 upstream modules. The reference run uses native sources and the upstream dumper. Agreement on these inputs is a compatibility check.

After fetching the pinned revision above, use a new work directory and the
[npm build prerequisites](../../docs/publish/npm.md). Set
`LEAN_BRIDGE_RUNTIME_ROOT` to the directory containing the shared
`main.mjs` and `main.wasm`. The packaging step uses the compiled bundle
without rebuilding Lean.

```sh
mkdir "$work/web"
node integrations/l4yaml/stage.mjs "$work/upstream" "$work/web/source" --web
lean-bridge build --project "$work/web/source" --target npm --output "$work/web/release"
node scripts/build-component-npm-package.mjs \
  --bundle "$work/web/release/bundle" --runtime "$LEAN_BRIDGE_RUNTIME_ROOT" \
  --output "$work/web/release/packages/npm"
node demos/package-bundle.mjs --l4yaml "$work/web"
```

The browser example imports `normalize` from `@lean-bridge/l4yaml`.
The bundler installs that package and its runtime from local archives, so
you don’t need a registry account. It checks the 12 native reference results,
the ten [guide examples](../../site-smgen/l4yaml/expected.json), and
the seven [mapping key examples](backport.json) before copying the browser
files. For each key example, [the test](check-keys.mjs) checks the output
against the native pilot and runs the output through the parser again.
The site shares the checked-input guide’s runtime and distributes the
original license with the parser.
Rebuild the site with `npm run demos:site` and run `npm run site:check`.

The installed npm package and the browser bundle passed all 29 checks:
12 original examples, ten guide examples, and seven mapping keys. We ran
the bundle in Chromium 151, Firefox 153, and WebKit 26.5. Each browser
returned the same text on a second pass through all seven key examples.
The [bundle record](../../site-smgen/constraints/bundle/lean-yaml-pilot/runtime/package-info.json)
includes the package receipt hash, generated TypeScript signature, source
hashes, and hashes of both Wasm files. This run used the local test
transport with Lean and Emscripten, not an isolated release build.

## Install and compare

Follow the [native package prerequisites](../../docs/publish/pypi.md) and run:

```sh
node scripts/lean-bridge.mjs build --project "$work/source" --target pypi --output "$work/release"
node integrations/l4yaml/check.mjs "$work/oracle" "$work/release"
```

The [comparison](check.mjs) verifies the package-set receipt, installs the local wheel without downloading dependencies, compares the included notice with the pinned LICENSE, and runs [consumer.py](consumer.py) with Python site packages disabled. A separate application only needs the wheel and Python. Use `import lean_yaml_pilot` and call `lean_yaml_pilot.normalize(text)`. The result is an `Ok` or `Err` with a string in `.value`.

The locally built 0.7.0 pilot wheel was installed offline on Linux x86-64 with glibc 2.36. Its 66,077,068-byte archive included the pinned license. This run used the local test engine. The [earlier locked wheel record](installed.json) remains evidence for 0.6.0 only.

All 12 original results and ten guide examples matched the upstream indexed
parser after JSON decoding. For the seven complex keys, the test compares
the output with the corrected examples in [backport.json](backport.json),
then parses the output again. All seven results stayed the same on that second pass.
