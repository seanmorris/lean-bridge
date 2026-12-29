import Verify

/-! Compile a closed unary dictionary operation to a checked pair transport.
    Reviewed inputs are expectations. Both modes inspect the current declaration. -/

open Lean Meta Elab Command
namespace LeanBridge.Dictionary

private def describe (repr : Representation) (fn adapter : Name) (value : Name) : Json :=
  Json.mkObj [
    ("schemaVersion", toJson 1),
    ("kind", toJson "lean-bridge-dictionary-projection"),
    ("declaration", toJson fn.toString),
    ("adapter", toJson adapter.toString),
    ("representation", toJson (if repr == .hashMap then "Std.HashMap" else "LeanBridge.Dictionary.Entries")),
    ("key", toJson "String"), ("value", toJson value.toString),
    ("order", toJson "unicode-scalar"), ("duplicates", toJson "reject")]

private def inspectOperation (repr : Representation) (fn : Name) : MetaM Name := do
  let .defnInfo info ← getConstInfo fn | throwError "expected a dictionary definition"
  let .forallE _ input output .default := info.type
    | throwError "expected a unary dictionary operation"
  unless info.levelParams.isEmpty && input == output && info.safety == .safe do
    throwError "expected a closed, safe dictionary operation preserving its type"
  let projection ← verifyProjection repr input
  let .const value [] := projection.valueType
    | throwError "expected a closed named dictionary value type"
  return value

/-- Compile a checked operation and expose its dictionary descriptor as a string. -/
syntax "derive_dictionary " ident " for " ident " as " ident &"descriptor" ident (&"reviewed" str)? : command

elab_rules : command
| `(derive_dictionary $representation:ident for $operation:ident as $adapter:ident
      descriptor $recordName:ident $[reviewed $expected:str]?) => do
  let repr ← match representation.getId with
    | `hashMap => pure Representation.hashMap
    | `entries => pure Representation.entries
    | _ => throwErrorAt representation "expected hashMap or entries"
  let fn ← liftCoreM <| realizeGlobalConstNoOverloadWithInfo operation
  let value ← liftTermElabM <| inspectOperation repr fn
  let ns ← getCurrNamespace
  let target := ns ++ adapter.getId
  let evidence := ns ++ recordName.getId
  let env ← getEnv
  if target == evidence || env.contains target || env.contains evidence then
    throwErrorAt adapter "dictionary adapter or descriptor name collision"
  let metadata := describe repr fn target value
  if let some expected := expected then
    let .ok review := Json.parse expected.getString
      | throwErrorAt expected "expected reviewed dictionary JSON"
    unless review == metadata && expected.getString == metadata.compress do
      throwErrorAt expected "reviewed dictionary differs from fresh compiler evidence"
  let ty := mkCIdent value
  let decode := mkCIdent (if repr == .hashMap then ``hashOfPairs else ``ofPairs)
  let encode := mkCIdent (if repr == .hashMap then ``hashToPairs else ``toPairs)
  let fnIdent := mkCIdent fn
  let bytes := Syntax.mkStrLit metadata.compress
  elabCommand (← `(def $adapter (pairs : Array (String × $ty)) : Except String (Array (String × $ty)) :=
    ($decode pairs) >>= fun input => $encode ($fnIdent input)))
  elabCommand (← `(def $recordName : String := $bytes))

end LeanBridge.Dictionary
