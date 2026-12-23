import L4YAML.Output.Dump
import Lean.Data.Json

/-! Dump hand-built values whose keys the pinned indexed parser does not
produce, or that only the raw parse path reaches. This file imports the dumper
alone, so it runs in the reference tree and in the pilot tree. -/

open L4YAML

def main : IO Unit := do
  let plain := YamlValue.plainScalar
  let alias := YamlValue.alias "k"
  let values : List YamlValue := [
    .mapping .block #[(.mapping .block #[(plain "x", plain "1")], plain "point")],
    .mapping .block #[(.sequence .block #[plain "a", plain "b"], plain "pair")],
    .mapping .block #[(plain "one\ntwo", plain "v")],
    .mapping .block #[(alias, plain "v")],
    .mapping .flow #[(alias, plain "v")],
    .mapping .block #[(alias, .sequence .block #[plain "a"])],
    .mapping .block #[(plain "second", alias)]]
  IO.println (Lean.toJson (values.map (Dump.dump ·))).compress
