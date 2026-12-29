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

This check runs independently of package generation. Generated bindings
still need a dictionary constructor in Binding IR, fresh verification in
the ordinary and reviewed compiler paths, and matching runtime support in
each profile. Never infer authorization from a type name or field layout.
