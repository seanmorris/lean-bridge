import L4YAML.FFI.FFI

-- Run upstream directly, without importing Pilot. Keep the safe API as
-- a separate observation: it has different validation and error formatting.
def main (paths : List String) : IO Unit := do
  for path in paths do
    let input ← IO.FS.readFile path
    let safe := L4YAML.FFI.parseSingleSafe input 0
    let baseline := match safe with
      | .ok value => ["ok", L4YAML.FFI.dumpValue value]
      | .error _ => ["error", L4YAML.FFI.resultSingleGetError safe]
    let indexed := match L4YAML.TokenParser.Indexed.parseYamlSingleIx input with
      | .ok value => ["ok", L4YAML.FFI.dumpValue value]
      | .error err => ["error", toString err]
    IO.println (Lean.toJson [indexed, baseline]).compress
