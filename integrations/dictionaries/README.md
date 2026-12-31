# Portable string dictionaries

These are reference adapters for a typed projection. They require an explicit
choice of dictionary representation. An ordinary `Array (String × α)` keeps
its array semantics, including ordering and repeated keys.

* `hashOfPairs` and `hashToPairs` use public operations on `Std.HashMap String α`
  with the standard string instances. Decode from pairs before inserting into
  the map so that a repeated key cannot silently overwrite a value.
* `Entries α` supports recursive inductives. Both `ofPairs` and `toPairs`
  check uniqueness, including values built directly with the constructor.
* The JavaScript boundary uses `fromEntries(pairs, decode)` and
  `toEntries(object, encode)`. Supply the codec for the declared value type.
  Decoding creates an object with a null prototype. Encoding reads own,
  enumerable data properties and rejects accessors, symbols and invalid Unicode.

Keys retain their exact spelling. Canonical entries use Unicode scalar order.
Use the sorted entries when serializing because JavaScript enumerates
integer-like property names in numeric order.

Run `bash integrations/dictionaries/check.sh` from the repository root with
the pinned Lean toolchain and Node. This recompiles the adapters and the
metadata checks in a temporary directory before testing the host boundary.

## Compiler checks

`Verify.lean` takes the requested representation and an elaborated Lean type.
For a hash map it compares the complete applied type, including equality and
hash instances, with the trusted adapter's input. For the recursive wrapper
it checks the defining module, constructor, parameters and single pairs field.
`Check.lean` exercises both paths and rejects a lookalike structure, ordinary
pair arrays, wrong keys, custom instances and mismatched requests.

## Compiled adapters

Import `Derive` and request a unary operation explicitly. For example,
`derive_dictionary hashMap for update as updateWire descriptor updateEvidence`
derives an `Array (String × Nat) → Except String (Array (String × Nat))`
transport for an update on `Std.HashMap String Nat`. The `entries` option
supports `Entries` with a named recursive value type. The original Lean
operation must be safe and preserve a closed dictionary type.

The version 1 projection descriptor records the operation, generated name,
key and value types, representation, order and duplicate policy. The optional
`reviewed` argument accepts canonical JSON text. It is compared byte for byte
against fresh compiler evidence before either declaration is emitted. Changes
to the evidence, name collisions and substitutions of ordinary pairs fail
elaboration. Both generated directions validate their own dictionary boundary.
Values nested inside a payload still need that payload's codec.

`Generated.lean` contains ordinary and reviewed examples, compiler refusal
checks and the fixture invoked by `generated-check.mjs`. The test pipe uses
decimal strings so a JSON number cannot round an arbitrary Lean natural.

The command is opt-in. Its descriptor is separate from the released v3
and v4 Binding IR contracts. The CLI does not yet infer dictionary sites
or install their generated host bindings. Never infer authorization from
a type name or field layout.

## Binding IR checks

The same check now also runs the native metadata extractor on the compiled
fixture. It binds the ordinary and reviewed adapters and an `Entries Payload`
operation with recursively nested array payloads to the companion contract.
It also checks that ordinary pairs receive no dictionary semantics and that
an approved v3 companion cannot authorize a different v4 document.

Lean accepts the separate recursive `Tree` example with an `Entries Tree`
field. The native extractor currently requires a named instantiation for the
nested generic structure. That export is excluded from companion selection.
The test records this limitation. See the
[contract and lifecycle](../../src/binding-ir/README.md#optional-companion-contract)
for the scope of the compiler and loader checks.
