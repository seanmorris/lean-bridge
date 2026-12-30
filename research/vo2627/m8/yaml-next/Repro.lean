import L4YAML.Parser.Composition
import L4YAML.Parser.IndexedComposition
import L4YAML.Output.Dump

open L4YAML

def checkReader (name : String) (readYaml : String → Except ScanError YamlValue) : IO Unit := do
  let input := "|+\n\n"
  let .ok value := readYaml input | throw (IO.userError "initial parse failed")
  unless value.asString? == some "\n" do throw (IO.userError "unexpected input value")
  let output := Dump.dump value
  let .ok again := readYaml output | throw (IO.userError "second parse failed")
  IO.println s!"{name} {repr input} → {repr value.asString?} → {repr output} → {repr again.asString?}"
  unless again.asString? == value.asString? do
    throw (IO.userError s!"{name} lost a line feed")

def main : IO Unit := do
  let mut failed := false
  for (name, reader) in [("ordinary", TokenParser.parseYamlSingle),
                         ("indexed", TokenParser.Indexed.parseYamlSingleIx)] do
    try checkReader name reader
    catch e =>
      IO.eprintln e
      failed := true
  if failed then throw (IO.userError "round trip changed the value")
