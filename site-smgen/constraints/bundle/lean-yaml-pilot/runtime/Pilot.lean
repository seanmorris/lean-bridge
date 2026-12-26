import L4YAML.Parser.IndexedComposition
import L4YAML.Output.Dump
import L4YAML.Output.Emitter

/-- Parse one document and write it back. Report an error if the written text
does not parse, or if its scalar text, item order, or structure changes when
it is read back. Tags, anchors, and formatting are not compared. -/
def Pilot.normalize (input : String) : Except String String :=
  match L4YAML.TokenParser.Indexed.parseYamlSingleIx input with
  | .error err => .error (toString err)
  | .ok value =>
    let text := L4YAML.Dump.dump value
    match L4YAML.TokenParser.Indexed.parseYamlSingleIx text with
    | .error err => .error ("normalized text does not parse: " ++ toString err)
    | .ok again =>
      if L4YAML.Emit.contentEq value again then .ok text
      else .error "normalized text reads back with different content"
