import Pilot
import YamlViews
import Lean.Data.Json

open L4YAML
open L4YAML.Scanner.Indexed

/-- Boundary cases for the changes covered by nasa-jpl/L4YAML#863. -/
def equations : IO Unit := do
  let mut count := 0
  for (n, suffix) in [(0, ""), (1, "\n"), (2, "\n\n"), (3, "\n\n\n")] do
    for prefixText in ["", "x", " ", "\t", "\r", "a\nb", "😀"] do
      let expected := if prefixText.isEmpty || n == 0 then prefixText else prefixText ++ "\n"
      unless applyChomp .clip (prefixText ++ suffix) == expected do
        throw (IO.userError "clip boundary")
      count := count + 1
    for acc in ["", "abc", "a\n", "β😀"] do
      unless foldBlockContentGo [] acc .start n == acc ++ suffix do
        throw (IO.userError "fold boundary")
      count := count + 1
  unless count == 44 do throw (IO.userError "boundary count")

def content (r : Except ScanError YamlValue) : Except String String := do
  let value ← r.mapError toString
  let scalar := (value.lookup? "v").getD value
  match scalar.asString? with
  | some s => return s
  | none => throw "missing scalar"

def readChild (input : String) : Except String String := do
  let root ← YamlViews.openStream input
  let some doc := YamlViews.child root 0 | throw "missing document"
  let child ← if YamlViews.kind doc == "map" then YamlViews.lookup doc "v" else pure (some doc)
  let some child := child | throw "missing field"
  match YamlViews.snapshot child with
  | .str s => return s
  | _ => throw "unexpected scalar type"

def result (r : Except String String) : List String :=
  match r with
  | .ok s => ["ok", s]
  | .error e => ["error", e]

def raw (reader : String → Except ScanError YamlValue) (input : String) : List String :=
  match reader input with
  | .error e => ["error", toString e]
  | .ok parsed =>
    let emitted := Dump.dump parsed
    emitted :: result (content (reader emitted))

def main (args : List String) : IO Unit := do
  equations
  for file in args do
    let input ← IO.FS.readFile file
    let a := content (TokenParser.parseYamlSingle input)
    let b := content (TokenParser.Indexed.parseYamlSingleIx input)
    let c := readChild input
    IO.println (Lean.toJson [result a, result b, result c,
      raw TokenParser.parseYamlSingle input, raw TokenParser.Indexed.parseYamlSingleIx input]).compress
