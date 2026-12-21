import L4YAML.Parser.IndexedComposition
import L4YAML.Output.Dump

def Pilot.normalize (input : String) : Except String String :=
  match L4YAML.TokenParser.Indexed.parseYamlSingleIx input with
  | .ok value => .ok (L4YAML.Dump.dump value)
  | .error err => .error (toString err)
