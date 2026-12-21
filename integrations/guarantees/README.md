# Read checkout guarantees in TypeScript

This offline prototype adds hover text to three functions in the [discount package](../../demos/lean-discount/README.md). It leaves the installed files and runtime imports alone. No editor plugin, network access, or Lean installation is required to read the evidence.

## Try a prepared release

Use Node 22 and a flat npm installation of the two archives identified in [discount.json](discount.json). Set `tools` to the absolute path of this directory. From the consumer project, inspect one function:

```sh
node "$tools/hover.mjs" node_modules allocateDiscount
```

The output includes Lean's full statement, axioms, links to the implementation and proof at a fixed revision, and the release receipt digest. The links open GitHub. The statements are local.

To show the same record beside your normal TypeScript signature, generate a declaration snapshot:

```sh
node "$tools/hover.mjs" node_modules > checkout.d.ts
```

Add this mapping to your project's `tsconfig.json`, keeping any other paths:

```json
{
  "compilerOptions": {
    "paths": {
      "@lean-gallery/discount": ["./checkout.d.ts"]
    }
  }
}
```

Use TypeScript's editor service with this configuration. Keep runtime resolution on the real npm package. If your bundler also reads TypeScript paths, use a separate editor configuration or skip the overlay.

Hover over the call in an `.mts` file:

```ts
import { allocateDiscount } from "@lean-gallery/discount";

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

The recorder verifies the receipt, recreates the npm archives from installed files, checks the compiled module's source hash, runs Lean over both source files, and asks Lean for each theorem and its axiom dependencies. It does not add claims to the compiler's assurance record. The second command uses the TypeScript language service against a relocated copy and exercises missing, changed, and stale inputs.

This prototype does not run a discovery service, change package resolution at runtime, or implement an IDE extension.
