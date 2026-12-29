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

For a local check with the repository's Lean toolchain and Node version, run
these commands here.

```sh
work=$(mktemp -d)
lean -o "$work/Portable.olean" Portable.lean
LEAN_PATH="$work" lean Check.lean
node --test check.mjs
```

Generated bindings still need a dictionary constructor in Binding IR, fresh
compiler evidence for the authorized representation, and matching support
in each selected runtime. A type name or a similar field layout alone must
never authorize a projection.
