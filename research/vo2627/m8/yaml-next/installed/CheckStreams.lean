import L4YAML.Parser.Composition
import L4YAML.Parser.IndexedComposition
import L4YAML.Output.Dump
import Lean.Data.Json

open L4YAML

def values (docs : Array YamlDocument) : Array (Option String) :=
  docs.map fun d => (d.value.lookup? "v").getD d.value |>.asString?

def check (input : String) (expected : Array String) : IO Bool := do
  let .ok docs := TokenParser.parseYaml input | throw (IO.userError "input rejected")
  let .ok indexed := TokenParser.Indexed.parseYamlIx input | throw (IO.userError "indexed input rejected")
  unless values docs == expected.map some && values indexed == values docs do
    throw (IO.userError s!"unexpected input text for {repr input}")
  let dumped := Dump.dumpDocuments docs
  let .ok again := TokenParser.parseYaml dumped | throw (IO.userError "output rejected")
  let .ok other := TokenParser.Indexed.parseYamlIx dumped | throw (IO.userError "indexed output rejected")
  unless values again == values other do throw (IO.userError "output readers disagree")
  return values docs != values again

def main (args : List String) : IO Unit := do
  let data ← IO.FS.readFile args.head!
  let .ok rows := Lean.Json.parse data >>= (Lean.fromJson? (α := Array (String × Array String)))
    | throw (IO.userError "expected [input, values] pairs")
  let mut changed := 0
  for (input, expected) in rows do
    if ← check input expected then changed := changed + 1
  IO.println s!"{changed} of {rows.size} streams changed"
