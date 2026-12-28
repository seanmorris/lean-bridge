# L4YAML compatibility pilot

This independent experiment uses [L4YAML 0.6.0](https://github.com/nasa-jpl/L4YAML/tree/122064d0c853be8d6c2f4cd255c6fcd67acc4ae8). It is not an upstream release or endorsement. The pinned revision targets Lean 4.32.0. The staging script copies Lean Bridge’s `lean-toolchain` file, which now selects Lean 4.37.1. The earlier Python results were recorded with Lean 4.32.2. The [0.7.0 tree](https://github.com/nasa-jpl/L4YAML/blob/d5cf364dd623863b4c4ccae06bb6753e2c12df72/lean-toolchain) targets 4.36.0 and is outside this test.

All three trees use [the scanner proof updates](scanner-proofs.mjs) for Lean 4.37.1. They use the public equations for string conversions without changing the theorem statements or parser. The pilot and web trees also apply [dump-keys.patch](dump-keys.patch). The comparison tree does not. See [Carried dumper fixes](#carried-dumper-fixes).

The [upstream FFI](https://github.com/nasa-jpl/L4YAML/blob/122064d0c853be8d6c2f4cd255c6fcd67acc4ae8/L4YAML/FFI/FFI.lean) exports Lean functions for a C shim and language bindings. It keeps document and value handles for traversal. The [pilot](Pilot.lean) takes one string and returns a copied dump or an error string. It reports an error when that text does not read back with the same scalar text, item order, and structure. Consumers do not own a parse tree or release any handles.

## What the wrapper changes

The default safe path was rejected at build time. In this revision, [tag collection and several limit checks](https://github.com/nasa-jpl/L4YAML/blob/122064d0c853be8d6c2f4cd255c6fcd67acc4ae8/L4YAML/Config/Limits.lean#L391) are partial definitions. Lean Bridge reported `unreviewed-implementation` for `L4YAML.collectTags.go`. We left the implementation check in place.

The experiment instead measures the separate [indexed single-document API](https://github.com/nasa-jpl/L4YAML/blob/122064d0c853be8d6c2f4cd255c6fcd67acc4ae8/L4YAML/Parser/IndexedComposition.lean#L126) on a fixed, trusted corpus. It does **not** enforce the safe API's resource limits. Do not use this example for untrusted documents.

The [direct probe](probe.mjs) gives the upstream `L4YAML.FFI.parseSingleSafe` declaration and its import closure to the native metadata extractor. It also returns `unreviewed-implementation`. This is a body rejection, not evidence that the recursive result type itself is unsupported.

## Carried dumper fixes

At the pinned revision, `Dump.dump` writes every block mapping key in block context. A key that is a block sequence, a block mapping, or a scalar with a line break comes out as text that fails to parse or that parses as a different document. Each string below is shown as JSON:

```text
input     "? - a\n  - b\n: pair\n"
upstream  "- a\n- b: pair"                  a two-item sequence
pilot     "[a, b]: pair"

input     "? |\n  line1\n  line2\n: v\n"
upstream  "|\n  line1\n  line2\n: v"        rejected: invalid implicit key
pilot     "\"line1\\nline2\\n\": v"
```

[dump-keys.patch](dump-keys.patch) changes `L4YAML/Output/Dump.lean` in two ways, with two helper definitions and six call sites:

- A block mapping key is an implicit key, a flow node on one line. A collection key takes flow style, and a scalar key with a line break is quoted.
- An alias key is separated from its value indicator. `:` is an anchor-name character, so `*k: v` names the anchor `k:`. The pilot's export cannot reach this case, because its parser resolves aliases before the dumper runs.

Both changes were sent upstream as [#750](https://github.com/nasa-jpl/L4YAML/pull/750) and [#753](https://github.com/nasa-jpl/L4YAML/pull/753). Upstream rewrote this file after 0.6.0, so the patch here is a hand port to the older functions. Remove it when the pilot moves to a release that contains both changes.

The [staging script](stage.mjs) applies the patch to the pilot and web trees only. It checks the SHA-256 of the file before and after, and it requires every context line at its stated position. The tree built for Oracle.lean keeps the upstream file.

[backport.json](backport.json) records seven documents and seven hand-built values, each with the upstream result and the pilot result. [backport-check.mjs](backport-check.mjs) keeps them apart from the existing controls:

- The reference tree must still return each recorded upstream result. A different result means the pin moved and the patch needs review.
- The pilot tree must return each recorded pilot result. A second `normalize` of an accepted text must return the same text.
- On the 12 fixtures and the guide's ten documents, the pilot must return exactly what upstream returns.

In the recorded native run, 11 of the 14 results differ by design: five documents and six values. All 22 controls matched. Run against a pilot tree without the patch, the check fails on the first changed document.

## Round-trip guard

`Pilot.normalize` parses its own output before returning it. If the text fails to parse, or its scalar text, item order, or structure changes when it is read back, the caller gets an error string and no document.

The comparison is upstream's [`Emit.contentEq`](https://github.com/nasa-jpl/L4YAML/blob/122064d0c853be8d6c2f4cd255c6fcd67acc4ae8/L4YAML/Output/Emitter.lean#L163). It compares scalar text, the order of items and pairs, and alias names. It ignores scalar style, tags, and anchors, so a quoted `"true"` that comes back as plain `true` still passes. The guard checks raw content. It does not check resolved types.

With the patched dumper the guard changes no recorded result. The seven documents and all 22 controls return what they returned without it. Run once against the unmodified dumper, it turned five of the seven documents into errors: four read back with different content and one failed to parse.

The native metadata extractor reports no diagnostic for the guarded export. From the same probe, a wrapper whose body calls a `partial` definition gets `unreviewed-implementation`.

## Reproduce the experiment

Start at the Lean Bridge repository root with the pinned Lean and Lake on PATH. Use a fresh directory for each run. The staging script reads Git objects at the exact revision, copies the upstream LICENSE unchanged, and selects the imported modules instead of building the documentation, proof census, or optional LeanCopilot tools.

```sh
mkdir -p build
work=$(mktemp -d "$PWD/build/yaml.XXXXXXXX")
git init -q "$work/upstream"
git -C "$work/upstream" fetch --no-tags --depth=1 https://github.com/nasa-jpl/L4YAML.git 122064d0c853be8d6c2f4cd255c6fcd67acc4ae8
node integrations/l4yaml/stage.mjs "$work/upstream" "$work/source"
node integrations/l4yaml/stage.mjs "$work/upstream" "$work/oracle" --oracle
lake -d "$work/oracle" build +L4YAML.FFI.FFI
node integrations/l4yaml/probe.mjs "$work/oracle"
node integrations/l4yaml/check.mjs "$work/oracle"
lake -d "$work/source" build Pilot
node integrations/l4yaml/backport-check.mjs "$work/oracle" "$work/source"
```

[Oracle.lean](Oracle.lean) runs both upstream APIs without importing the bridge wrapper. The [12 fixtures](cases.json) include anchors, a block scalar, Unicode, malformed escapes, an undefined alias, and a multi-document stream. Seven inputs succeeded and five were rejected. Both upstream functions produced identical results on those inputs. This does not establish that they agree on other documents.

The [staging script](stage.mjs) copied 42 upstream modules (1,289,656 bytes with the patch) for the pilot and 47 (1,361,323 bytes) for the comparison. The pilot uses three imports and ten lines of Lean for the conversion and its check. It does not carry upstream’s C shim, Python extension, or Rust bindings. The largest source dependencies include scanner proofs. Building the selected modules checks those imports, not the complete upstream proof suite. No theorem here establishes correctness of the Python translation.

Keep the [upstream notice and conditions](https://github.com/nasa-jpl/L4YAML/blob/122064d0c853be8d6c2f4cd255c6fcd67acc4ae8/LICENSE) with source and binary distributions. The upstream file includes its own terms and an Apache 2.0 reference. This local pilot does not authorize publication.

## Build the browser example

The [adoption guide](../../docs/concepts/adoption.md#try-l4yaml) uses the
same wrapper. Its buttons select ten inputs from
[scenarios.mjs](../../site-smgen/l4yaml/scenarios.mjs). The page passes the selected string to the
installed npm package. It never reads YAML from a URL, textarea, or upload.

The unmodified import tree needs the Lean compiler at initialization.
The shared Wasm runtime rejected `initialize_Lean`,
`initialize_Lean_Elab_Declaration`, and `initialize_Lean_Data_Json`.
The [web staging step](stage.mjs) therefore takes a different path from
the Python build:

- It expands the project's `lemma` shorthand to `theorem` and removes
  `yaml_spec` annotations. This drops the three modules that register the
  macro and documentation attributes. The proofs still have to compile.
- It omits the JSON encoders and decoders for optional dump settings.
  The wrapper always uses L4YAML's defaults.

That leaves 39 upstream modules. No browser runtime imports were added.
The reference run uses unmodified upstream sources, not this adapted tree.
Agreement on these inputs is a compatibility check, not a proof of equivalence.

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
you don’t need a registry account. It checks the 12 Python observations,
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

We built the [recorded wheel](installed.json) with the locked Nix build in Docker
and installed it offline on Linux x86-64 with Python 3.11 and glibc 2.41.
The client needed neither Lean nor the upstream source tree.

All 12 original results and ten guide examples matched the upstream indexed
parser after JSON decoding. For the seven complex keys, the test compares
the output with the corrected examples in [backport.json](backport.json),
then parses the output again. All seven results stayed the same on that second pass.

The wheel requires glibc 2.38 or newer. It compressed 161,335,008 bytes to
50,916,304 bytes. The shared Lean library accounted for 158,401,256
uncompressed bytes, compared with 2,488,088 for the component.
