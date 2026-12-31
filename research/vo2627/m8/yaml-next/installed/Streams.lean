import Yaml
import L4YAML.Parser.IndexedComposition
import Lean.Data.Json

open L4YAML

def values (docs : Array YamlDocument) : Array (Option String) :=
  docs.map fun d => (d.value.lookup? "v").getD d.value |>.asString?

def verify (source : String) : IO Unit := do
  let .ok docs := TokenParser.parseYaml source | throw (IO.userError "unexpected stream parse failure")
  let text := Dump.dumpDocuments docs
  let .ok again := TokenParser.parseYaml text | throw (IO.userError "bad emitted stream")
  let .ok ix := TokenParser.Indexed.parseYamlIx text | throw (IO.userError "bad indexed stream")
  unless values again == values ix do throw (IO.userError "different readers")
  let guarded := match Yaml.normalize source with
    | .ok s => ["ok", s]
    | .error err => ["error", err]
  IO.println (Lean.Json.mkObj [("input",Lean.toJson source),("before",Lean.toJson (values docs)),
    ("dump",Lean.toJson text),("after",Lean.toJson (values again)),("guarded",Lean.toJson guarded)]).compress

def main (args : List String) : IO Unit := do
  let inputs ← IO.FS.readFile args.head!
  let .ok rows := Lean.Json.parse inputs >>= (Lean.fromJson? (α := Array String)) | throw (IO.userError "bad fixture")
  for s in rows do verify s
