import Pilot
import Lean.Data.Json

/-! Run the pilot's export on each file. Print one JSON row per input:
the tag, the text, and what a second `normalize` of an `ok` text does. -/

def main (paths : List String) : IO Unit := do
  for path in paths do
    let input ← IO.FS.readFile path
    let row := match Pilot.normalize input with
      | .ok text =>
        let again := match Pilot.normalize text with
          | .ok second => if second == text then "stable" else "changed"
          | .error _ => "rejected"
        ["ok", text, again]
      | .error err => ["error", err, ""]
    IO.println (Lean.toJson row).compress
