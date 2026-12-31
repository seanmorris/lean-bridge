import Dictionaries
import Verify

open Lean Meta LeanBridge.Dictionary

namespace Evidence

private def origin (name : Name) : MetaM String := do
  let env ← getEnv
  let some i := env.getModuleIdxFor? name | throwError "no module for {name}"
  return toString env.header.moduleNames[i.toNat]!

-- Keep every application, universe and constant in a trusted instance spine.
private partial def spine (e : Expr) : MetaM Json := do
  match e with
  | .const name levels =>
    unless levels.all (· == .zero) do throwError "nonzero universe {e}"
    return toJson [name.toString, toString levels.length, ← origin name]
  | .app f a => return Json.arr #[← spine f, ← spine a]
  | _ => throwError "unsupported instance expression"

private def unary (name : Name) : MetaM (Expr × Expr) := do
  let .defnInfo d ← getConstInfo name | throwError "expected definition"
  unless d.safety == .safe && d.levelParams.isEmpty && (← origin name) == "Dictionaries" do
    throwError "unapproved declaration {name}"
  let .forallE _ input output .default := d.type | throwError "expected explicit argument"
  unless input == output && !output.hasLooseBVars do throwError "different result"
  return (input, output)

private def checkSite (name : Name) (rep : Representation) (nested : Bool)
    (input : Bool) (t : Expr) : MetaM Json := do
  let mut actual := t
  let mut path := ""
  if nested then
    let c ← getConstInfoCtor ``Probe.Nested.Tree.branch
    let .forallE field arg result .default := c.type | throwError "invalid branch"
    unless c.induct == ``Probe.Nested.Tree && c.numFields == 1 &&
        field == `children && result == t && t == mkConst c.induct &&
        (← origin c.name) == "Corpus" do throwError "incorrect recursive site"
    actual := arg
    path := "." ++ c.name.toString ++ "." ++ field.toString
  let projection ← verifyProjection rep actual
  let value := projection.valueType
  let expected := if nested then ``Probe.Nested.Tree else ``Probe.Tree
  unless value == mkConst expected && (← origin expected) == "Corpus" do
    throwError "incorrect value argument"
  let head := actual.getAppFn.constName!
  let hash := rep == .hashMap
  let instances ← if hash then (actual.getAppArgs.extract 2 4).mapM spine else pure #[]
  let adapter := if hash then (if input then ``hashOfPairs else ``hashToPairs)
    else (if input then ``ofPairs else ``toPairs)
  unless (← origin adapter) == "Portable" do throwError "untrusted adapter"
  return Json.mkObj [
    ("binding", toJson name.toString), ("field", toJson path),
    ("direction", toJson (if input then "parameters[0]" else "result")),
    ("head", toJson head.toString), ("module", toJson (← origin head)),
    ("value", toJson expected.toString), ("adapter", toJson adapter.toString),
    ("instances", Json.arr instances)]

run_meta do
  let mut rows := #[]
  for (name, rep, nested) in [
      (``Selected.hashTrees, Representation.hashMap, false),
      (``Selected.entryTrees, .entries, false),
      (``Selected.nestedTrees, .entries, true),
      (``Selected.badEntries, .entries, false),
      (``Selected.badNested, .entries, true)] do
    let (arg, result) ← unary name
    rows := rows.push (← checkSite name rep nested true arg)
    rows := rows.push (← checkSite name rep nested false result)
  IO.println (Json.arr rows).compress

end Evidence
