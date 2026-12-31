import Lake
open Lake DSL Lean

package «block-scalar-review»

/-- Read the built library from a separate checkout, without changing its manifest. -/
private def runProbe (repo : System.FilePath) (files : Array String)
    (expected : UInt32 := 0) : IO String := do
  let r ← IO.Process.output {
    cmd := "lake", cwd := some repo, args := #["env", "lean", "--run"] ++ files }
  unless r.exitCode == expected do
    throw (IO.userError s!"{files[0]!} returned {r.exitCode}, expected {expected}\n{r.stderr}\n{r.stdout.take 400}")
  return r.stdout.trimAscii.toString

/-- Check both readers on each fixture. Compare triples of original, emitted and reread text. -/
private def countChanged (lines : String) (expected : Array String) : Except String Nat := do
  let rows := lines.splitOn "\n"
  unless expected.size == 1566 && rows.length == expected.size do throw "wrong corpus size"
  let mut changed := 0
  for line in rows, want in expected, i in [:rows.length] do
    let pair ← (← Json.parse line).getArr?
    unless pair.size == 2 && pair[0]! == pair[1]! do throw s!"reader mismatch at {i}"
    let before ← pair[0]!.getObjValAs? String "value"
    let after ← pair[0]!.getObjValAs? String "again"
    unless before == want do throw s!"input value mismatch at {i}"
    if after != want then changed := changed + 1
  return changed

script verify (args) do
  let [repo, fixtures, version] := args
    | throw (IO.userError "usage: verify CHECKOUT FIXTURES original|patched")
  unless version == "original" || version == "patched" do throw (IO.userError "invalid version")
  let original := version == "original"
  let dir ← IO.FS.realPath fixtures
  let root ← IO.FS.realPath repo
  let corpus := dir / ".." / "followup"
  let repro ← runProbe root #[(dir / ".." / "Repro.lean").toString] (if original then 1 else 0)
  unless repro.contains "ordinary " && repro.contains "indexed " do throw (IO.userError "missing readers")
  IO.println repro
  let input ← IO.FS.readFile (corpus / "expected.json")
  let expected ← IO.ofExcept (Json.parse input >>= fromJson? (α := Array String))
  let rows ← runProbe root #[(corpus / "Chomp.lean").toString, (corpus / "inputs.json").toString]
  let n ← IO.ofExcept (countChanged rows expected)
  IO.println s!"{n} of {expected.size} selected scalar values changed"
  unless n == (if original then 495 else 0) do throw (IO.userError "unexpected scalar changes")
  let result ← runProbe root #[(dir / "CheckStreams.lean").toString, (dir / "stream-cases.json").toString]
  IO.println result
  unless result == (if original then "36" else "0") ++ " of 48 streams changed" do
    throw (IO.userError "unexpected stream changes")
  return 0
