# TypeScript editor help

## Read constraints from a package

New npm builds include JSDoc in the public JavaScript and TypeScript files. The [mirror example](mirror/DependentFin.lean) supplies the hover text through a Lean docstring. The generator gets the rule for `value` from its `Fin bound` type. Changing the docstring does not change the check.

Use the [author setup](../../docs/lean/setup.md) and the [npm build and installation steps](../../docs/lean/first-component.md) with [mirror](mirror) as the Lake project. In a TypeScript consumer, hover over `mirror` and request signature help on `2n`:

```ts
import { mirror } from "dependentfin";

const i = mirror(8n, 2n);
```

The [guide screenshots](../../docs/javascript-typescript.md#read-the-constraints-in-your-editor) use Monaco 0.52.2 and the installed declarations. The separate policy example covers generated record links and cleanup. After [installing the policy archives](../../demos/lean-policy/README.md), run `node integrations/guarantees/check-native-help.mjs /path/to/consumer` from the repository root. The script checks that TypeScript suggests `evaluate` after `ev` in the import and that the suggestion matches the hover text. It also checks signature help and the instructions for releasing the result of `prepare`.

## Read an interval proof

Build [intervals](intervals) as the Lake project using the same npm steps. Install the component and runtime archives. Run `lean-bridge inspect --package node_modules/intervals --symbol width` from your application directory. The [walkthrough](../../docs/concepts/auditable-claims.md#inspect-an-installed-function) explains the difference between checking the input and proving the calculation.

Copy [checked-intervals.mts](checked-intervals.mts) into that application. Run `npx tsc --strict --target ES2022 --module NodeNext checked-intervals.mts`, then `node checked-intervals.mjs`. The example checks ordinary calls, rejected inputs, and the difference between changing the form and changing the checked copy.

## Inspect a specific checkout guarantee

This offline prototype adds hover text to three functions in the [discount package](../../demos/lean-discount/README.md). It leaves the installed files and runtime imports alone. No editor plugin, network access, or Lean installation is required to read the evidence.

## Try a prepared release

Use Node 22 and a flat npm installation of the two archives identified in [discount.json](discount.json). Set `tools` to the absolute path of this directory. From the consumer project, inspect one function:

```sh
node "$tools/hover.mjs" node_modules allocateDiscount
```

The output includes Lean's full statement, axioms, links to the implementation and proof at a fixed revision, and the release receipt digest. The links open GitHub. The statements are local.

To inspect the same reviewed map with the CLI, use its independently recorded digest from [hover.mjs](hover.mjs):

```sh
lean-bridge inspect --package node_modules/@lean-bridge/discount \
  --symbol allocateDiscount --evidence "$tools/discount.json" \
  --evidence-sha256 fd19d4ae16032d3308c69a7d978affd4e0ff128690db17ca46612efb6b4b1f65
```

The CLI compares both installed packages with the map. It labels the theorem as editor evidence because the discount package doesn’t select a theorem for this function.

To show the same record beside your normal TypeScript signature, generate a declaration snapshot:

```sh
node "$tools/hover.mjs" node_modules > checkout.d.ts
```

Add this mapping to your project's `tsconfig.json`, keeping any other paths:

```json
{
  "compilerOptions": {
    "paths": {
      "@lean-bridge/discount": ["./checkout.d.ts"]
    }
  }
}
```

Use TypeScript's editor service with this configuration. Keep runtime resolution on the real npm package. If your bundler also reads TypeScript paths, use a separate editor configuration or skip the overlay.

Hover over the call in an `.mts` file:

```ts
import { allocateDiscount } from "@lean-bridge/discount";

const result = allocateDiscount({
  currency: "USD",
  discount: 1n,
  items: [{ id: 1, price: 2n, quantity: 1n, eligible: true }]
});
```

The theorem applies when allocation succeeds. The hover lists that assumption separately from the order checks. `validateAllocation` has an equivalence theorem, and `calculateRefund` has a bound on an accepted refund. None of these three claims assumes an unproved conjecture. The pilot refuses conjecture-dependent claims. It makes no claim about payment storage, the JavaScript adapter, or unrelated exports.

**Refresh the snapshot after every installation.** Run the generation command as a required step before type checking. A mismatch exits nonzero. Remove the paths entry and generated file to return to the original declarations. The editor cannot detect package changes by reading a static comment.

## Evidence and limits

The version 1 map names the selected symbol, its Lean declaration, the printed theorem and axioms, human explanations, source hashes, component and runtime tree digests, compressed archive digests, and the package-set receipt digest. The author selected the theorem links. A reference to a function in an arbitrary theorem does not establish that function's correctness.

The reader checks the map against a reviewed digest in the tool. It reads both installed trees without importing the packages and refuses drift, extra files, and symbolic links inside the packages. A matching local digest does not authenticate the publisher. Obtain the tool and digest from a trusted revision. The output carries no verification badge.

## Reproduce the author check

From the repository root with the pinned Lean toolchain on PATH, set `modules` to the consumer's absolute `node_modules` path and `feed` to the verified npm handoff. The Git checkout needs the pinned source commit. Run:

```sh
node integrations/guarantees/record.mjs "$modules" "$feed/package-set-receipt.json" | cmp - integrations/guarantees/discount.json
node integrations/guarantees/check-installed.mjs "$modules"
```

The recorder verifies the compressed archives against the receipt. It compares each uncompressed tar stream with one rebuilt from the installed files, including file names, headers, and contents. This lets you check a package built with another zlib version without changing its recorded archive hash.

The recorder also checks the compiled module's source hash, runs Lean over both source files, and asks Lean for each theorem and its axiom dependencies. It does not add claims to the compiler's assurance record. The second command uses the TypeScript language service against a relocated copy and checks the original parameter help, the added theorem text, and rejection of missing, changed, or stale inputs.

This prototype does not run a discovery service, change package resolution at runtime, or implement an IDE extension.
