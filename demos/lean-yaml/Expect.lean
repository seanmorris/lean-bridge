import Yaml
import Lean.Data.Json
open Lean L4YAML.Schema

def typedJson : YamlType → Json
  | .null => Json.null
  | .bool b => Json.bool b
  | .int n => Json.mkObj [("int", Json.str (toString n))]
  | .float (.finite f) => Json.mkObj [("float", Json.str (toString f.toBits))]
  | .float (.inf true) => Json.mkObj [("float", Json.str "inf")]
  | .float (.inf false) => Json.mkObj [("float", Json.str "-inf")]
  | .float .nan => Json.mkObj [("float", Json.str "nan")]
  | .str s => Json.str s
  | .seq items => Json.arr (goItems items.toList).toArray
  | .map pairs => Json.mkObj [("map", Json.arr (goPairs pairs.toList).toArray)]
where
  goItems : List YamlType → List Json
    | [] => []
    | v :: rest => typedJson v :: goItems rest
  goPairs : List (YamlType × YamlType) → List Json
    | [] => []
    | (k, v) :: rest => Json.arr #[typedJson k, typedJson v] :: goPairs rest

def text (r : Except String String) : Json :=
  match r with
  | .ok value => Json.arr #[Json.str "ok", Json.str value]
  | .error err => Json.arr #[Json.str "error", Json.str err]

def main (paths : List String) : IO Unit := do
  for path in paths do
    let input ← IO.FS.readFile path
    let parsed := match Yaml.parse input with
      | .ok docs => Json.arr #[Json.str "ok", Json.arr (docs.map typedJson)]
      | .error err => Json.arr #[Json.str "error", Json.str err]
    IO.println (Json.mkObj [("input", Json.str input), ("normalize", text (Yaml.normalize input)),
      ("canonical", text (Yaml.canonical input)), ("parse", parsed)]).compress
