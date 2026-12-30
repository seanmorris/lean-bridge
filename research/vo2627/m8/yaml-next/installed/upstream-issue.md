# Dumping a block scalar can drop a trailing line feed

At [9415063](https://github.com/nasa-jpl/L4YAML/commit/94150639e46ae891ca609d8e195138548af0dc36) on `fix-a-grammar-completeness`, both parsers preserve the single line feed in `"|+\n\n"`. After `Dump.dump` writes the parsed value, both parsers read an empty string. This affects callers that read, change and save a document.

## Reproduce

With Lean 4.37.1, build `L4YAML.Parser.Composition` and `L4YAML.Output.Dump`. Save the following as a temporary Lean file and run `lake env lean --run /path/to/Repro.lean` from the repository root.

```lean
import L4YAML.Parser.Composition
import L4YAML.Output.Dump

open L4YAML

def main : IO Unit := do
  let .ok v := TokenParser.parseYamlSingle "|+\n\n" | throw (IO.userError "input rejected")
  let text := Dump.dump v
  let .ok again := TokenParser.parseYamlSingle text | throw (IO.userError "output rejected")
  IO.println (repr (v.asString?, text, again.asString?))
```

The output is `(some "\n", "|\n\n", some "")`. The second read should recover `some "\n"`. Either a keep indicator or a quoted scalar can preserve this content.

## Proposed scope

When the scalar has no block metadata, derive the chomping indicator from its content. Preserve the line breaks in folded text and reuse the final break before the next field, item or document. Keep explicit metadata and both readers unchanged. The two existing exact-output lemmas would reflect the new spelling. I would check content on reread and use output guards for separators.

Does this scope fit the writer’s intended contract, including the change to emitted text when metadata is absent?
