# Canonical Binding IR

The Binding IR is the semantic handoff between a verified source producer and every host-language backend. It records what a declaration means at the package boundary without embedding Lean syntax or host transport choices.

## Contract contents

A document identifies its schema version, producer, component, declarations, types, resources, capabilities, documentation, and assurance. Declaration records describe:

- stable names and source identities;
- parameters, results, methods, properties, and constructors;
- copied versus identity-bearing values;
- mutability, ownership, borrows, retention, and lifetimes;
- declared failures and result delivery;
- callbacks, iterators, asynchronous operations, and finite generic specializations;
- target requirements and capability gaps; and
- proof, assumption, trust, and provenance references.

The [JSON Schema](../../schema/binding-ir.schema.json) defines the machine-readable shape. Runtime validation applies semantic checks that JSON Schema alone cannot express.

## Module map

| Module | Responsibility |
|---|---|
| [`contract.mjs`](contract.mjs) | Validates document structure, cross-references, names, semantic combinations, and migration inputs. |
| [`canonical.mjs`](canonical.mjs) | Parses, canonicalizes, hashes, diagnoses versions, and runs supported migrations. |
| [`frontend.mjs`](frontend.mjs) | Creates a namespaced producer frontend so source-specific metadata cannot leak into the shared core. |
| [`semantic-parity.mjs`](semantic-parity.mjs) | Compiles the shared semantic corpus and compares language projections. |
| [`package-gate.mjs`](package-gate.mjs) | Generates selected packages, checks required files, and audits forbidden public surfaces. |
| [`sha256.mjs`](sha256.mjs) | Computes the text hash used by canonical identity helpers. |

## Identity and compatibility

Canonicalization removes irrelevant representation differences before hashing. The resulting hash identifies the exact semantic contract consumed by generators and packages. Version diagnostics distinguish a supported document, a migratable older document, and an incompatible version.

A migration may translate a known older representation. It cannot invent missing ownership, failure, or assurance semantics. Incomplete meaning remains an adapter question or validation failure.

## Authority boundary

Source frontends may populate namespaced producer metadata. Backends may choose idiomatic projections. Neither may override a core decision. A backend that cannot represent a required decision reports a capability gap and blocks support promotion.

## Change procedure

1. Update the schema and runtime validator together.
2. Add accepted and rejected fixtures for the new invariant.
3. Decide whether older documents need a deterministic migration.
4. Update each affected ABI compiler and backend.
5. Update semantic parity, package gate, and canonical hash tests.
6. Record the architecture consequence when the change affects interoperability or ownership.

Start with [`../../tests/binding-ir-contract.test.mjs`](../../tests/binding-ir-contract.test.mjs), [`../../tests/binding-semantic-parity.test.mjs`](../../tests/binding-semantic-parity.test.mjs), and [`../../tests/generated-package-gate.test.mjs`](../../tests/generated-package-gate.test.mjs). See the [Binding IR architecture](../../docs/architecture/binding-ir.md) for the accepted design.

## Optional companion contract

[companions.mjs](companions.mjs) implements version 1 of an experimental
companion document. The original canonical v3 or v4 document keeps its
identity. Choose the validator for the source version first. Use the canonical
output of that validator and freshly compiled dictionary descriptors as the
inputs to `deriveBindingCompanions`. The optional final review argument must
match all resulting bytes. Never populate compiler facts from that review.

Each dictionary names the original operation, its explicit adapter, its
representation and its key and value types. Only a corresponding checked
unary pair transport can receive that projection. Each View selection
names a pure synchronous Lean export with a copied result. The result hash
identifies the root reference. The complete IR hash also binds all reachable
nominal definitions. Recursive references are visited once per definition.

An installer that opts in must compare the independently measured backend
receipt using `requireBindingCompanions`. The receipt must bind the same
contract digest and support every selected capability. A missing or stale
receipt fails a companion request. Copy-only consumers pass no request and
retain their existing loader and result semantics. The compiler test exercises
negotiation using a fixture receipt. Generic generators and installed loaders
still need to emit and verify these receipts before enabling any capability.

### View lifetime contract

- The companion call roots the Lean result before returning an owning View.
  Navigation borrows from the owner. A retained child gets an independent
  root. Disposing an owner expires its borrows and leaves retained roots live.
- Validate runtime, owner, generation, slot and expected type before each use.
  An expired, foreign, retired or mismatched reference must fail before a call
  can reach Lean. Pass a compatible live reference back on its owning runtime.
- A snapshot copies the selected subtree within the copy budgets. Mutating it
  cannot affect the View. An edit runs the corresponding Lean constructors and
  returns a new owner. Rejection or allocation failure leaves the original live.
- A worker owns its handles. Cancellation of dispatched work or a timeout
  retires the worker and all outstanding references. Release roots on every
  exit path or retire the failed runtime. Never reuse a handle on a replacement.

Run `bash integrations/dictionaries/check.sh` to compile the adapter fixture,
extract its real interface and exercise version, selection and review checks.
