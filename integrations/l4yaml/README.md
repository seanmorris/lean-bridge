# L4YAML compatibility pilot

This independent experiment uses [L4YAML 0.6.0](https://github.com/nasa-jpl/L4YAML/tree/122064d0c853be8d6c2f4cd255c6fcd67acc4ae8). It is not an upstream release or endorsement. The pinned revision targets Lean 4.32.0. Both paths here use the bridge's Lean 4.32.2. The [0.7.0 tree](https://github.com/nasa-jpl/L4YAML/blob/d5cf364dd623863b4c4ccae06bb6753e2c12df72/lean-toolchain) targets 4.36.0 and is outside this test.

The [upstream FFI](https://github.com/nasa-jpl/L4YAML/blob/122064d0c853be8d6c2f4cd255c6fcd67acc4ae8/L4YAML/FFI/FFI.lean) exports Lean functions for a C shim and language bindings. It keeps document and value handles for traversal. The [pilot](Pilot.lean) takes one string and returns a copied dump or an error string. Consumers do not own a parse tree or release any handles.

## What the wrapper changes

The default safe path was rejected at build time. In this revision, [tag collection and several limit checks](https://github.com/nasa-jpl/L4YAML/blob/122064d0c853be8d6c2f4cd255c6fcd67acc4ae8/L4YAML/Config/Limits.lean#L391) are partial definitions. Lean Bridge reported `unreviewed-implementation` for `L4YAML.collectTags.go`. We left the implementation check in place.

The experiment instead measures the separate [indexed single-document API](https://github.com/nasa-jpl/L4YAML/blob/122064d0c853be8d6c2f4cd255c6fcd67acc4ae8/L4YAML/Parser/IndexedComposition.lean#L126) on a fixed, trusted corpus. It does **not** enforce the safe API's resource limits. Do not use this example for untrusted documents.

The [direct probe](probe.mjs) gives the upstream `L4YAML.FFI.parseSingleSafe` declaration and its import closure to the native metadata extractor. It also returns `unreviewed-implementation`. This is a body rejection, not evidence that the recursive result type itself is unsupported.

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
```

[Oracle.lean](Oracle.lean) runs both upstream APIs without importing the bridge wrapper. The [12 fixtures](cases.json) include anchors, a block scalar, Unicode, malformed escapes, an undefined alias, and a multi-document stream. Seven inputs succeeded and five were rejected. Both upstream functions produced identical results on those inputs. This does not establish that they agree on other documents.

The [staging script](stage.mjs) copied 41 upstream modules (1,280,979 bytes) for the pilot and 47 (1,361,323 bytes) for the comparison. The pilot uses two imports and four lines of Lean for the conversion. It does not carry upstream’s C shim, Python extension, or Rust bindings. The largest source dependencies include scanner proofs. Building the selected modules checks those imports, not the complete upstream proof suite. No theorem here establishes correctness of the Python translation.

Keep the [upstream notice and conditions](https://github.com/nasa-jpl/L4YAML/blob/122064d0c853be8d6c2f4cd255c6fcd67acc4ae8/LICENSE) with source and binary distributions. The upstream file includes its own terms and an Apache 2.0 reference. This local pilot does not authorize publication.

## Install and compare

Follow the [native package prerequisites](../../docs/publish/pypi.md) and run:

```sh
node scripts/lean-bridge.mjs build --project "$work/source" --target pypi --output "$work/release"
node integrations/l4yaml/check.mjs "$work/oracle" "$work/release"
```

The [comparison](check.mjs) verifies the package-set receipt, installs the local wheel without downloading dependencies, compares the included notice with the pinned LICENSE, and runs [consumer.py](consumer.py) with Python site packages disabled. A separate application only needs the wheel and Python. Use `import lean_yaml_pilot` and call `lean_yaml_pilot.normalize(text)`. The result is an `Ok` or `Err` with a string in `.value`.

The [recorded run](installed.json) used the local native builder on Linux x86-64 and Python 3.11 with glibc 2.39. All 12 Python results matched the upstream indexed parser byte for byte after JSON decoding. The wheel requires glibc 2.38 or newer. It compressed 161,154,404 bytes to 52,154,232 bytes. The shared Lean library accounted for 158,401,256 uncompressed bytes, compared with 2,430,696 for the component. No upstream Lean source tree or compiler was required at the call site.
