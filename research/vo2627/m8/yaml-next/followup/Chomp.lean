import L4YAML.Parser.Composition
import L4YAML.Parser.IndexedComposition
import L4YAML.Output.Dump
import Lean.Data.Json
open L4YAML Lean

def content (v : YamlValue) : Option String :=
  match v with
  | .mapping _ kv _ _ => match kv[0]? with
    | some (_, YamlValue.scalar s) => some s.content
    | _ => none
  | .scalar s => some s.content
  | .sequence _ items _ _ => match items[0]? with
    | some (YamlValue.scalar s) => some s.content
    | _ => none
  | _ => none

def probe (parse : String → Except ScanError YamlValue) (s : String) : Json :=
  match parse s with
  | .error e => Json.mkObj [("error", toJson (toString e))]
  | .ok v =>
    let dump := Dump.dump v
    let reread := match parse dump with
      | .ok v' => toJson (content v')
      | .error err => Json.mkObj [("error", toJson (toString err))]
    Json.mkObj [("value", toJson (content v)), ("dump", toJson dump), ("again", reread)]

def main (args : List String) : IO Unit := do
  let data ← IO.FS.readFile args.head!
  let .ok rows := Json.parse data >>= (fromJson? (α := Array String)) | throw (IO.userError "JSON input")
  for s in rows do
    IO.println (Json.arr #[probe TokenParser.parseYamlSingle s, probe TokenParser.Indexed.parseYamlSingleIx s]).compress
