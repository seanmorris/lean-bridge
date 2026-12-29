import Lean
import Portable

/-! Inspect the elaborated boundary type. Never infer authorization from a
    printed name, the spelling of a local instance, or an array's shape. -/

open Lean Meta
namespace LeanBridge.Dictionary

inductive Representation where
  | hashMap
  | entries
  deriving BEq, Repr

structure Projection where
  representation : Representation
  valueType : Expr

/-- The standard key instances are the ones used by the actual encoder.
    Avoid synthesizing new instances in the environment of the caller. -/
private def checkHash (type : Expr) : MetaM Expr := do
  let info ← getConstInfo ``hashToPairs
  let args := type.getAppArgs
  unless args.size == 4 && args[0]! == mkConst ``String do
    throwError "portable dictionary keys must be String"
  let value := args[1]!
  let .forallE _ _ body _ := info.type | throwError "invalid hash adapter"
  let .forallE _ expected _ _ := body.instantiate1 value | throwError "invalid hash adapter"
  unless type == expected do
    throwError "dictionary requires the adapter's standard String equality and hash instances"
  return value

/-- Verify the single constructor and exact field in the compiled environment.
    The authorized wrapper comes from the same module as the trusted adapters. -/
private def checkEntries (type : Expr) : MetaM Expr := do
  let env ← getEnv
  let some origin := env.getModuleIdxFor? ``toPairs | throwError "missing dictionary adapter"
  unless env.getModuleIdxFor? ``Entries == some origin do
    throwError "unrecognized entries declaration"
  let ind ← getConstInfoInduct ``Entries
  let some fields := getStructureInfo? env ind.name | throwError "expected an entries structure"
  unless ind.numParams == 1 && ind.numIndices == 0 && ind.ctors == [``Entries.mk] &&
      fields.fieldNames == #[`pairs] && type.isAppOfArity ind.name 1 do
    throwError "invalid dictionary declaration"
  let value := type.appArg!
  let ctor ← getConstInfoCtor ``Entries.mk
  let .forallE _ _ body _ := ctor.type | throwError "expected a value parameter"
  let .forallE _ actual result _ := body.instantiate1 value | throwError "expected an entries field"
  let pair := mkApp2 (mkConst ``Prod [.zero, .zero]) (mkConst ``String) value
  unless actual == mkApp (mkConst ``Array [.zero]) pair && result == type do
    throwError "entries must contain exactly Array (String × α)"
  return value

/-- Call on a fresh compiler expression for each explicitly requested projection.
    The return value stays in the local context of the caller's declaration. -/
def verifyProjection (request : Representation) (type : Expr) : MetaM Projection := do
  let value ← match request with
    | .hashMap => checkHash type
    | .entries => checkEntries type
  return ⟨request, value⟩

end LeanBridge.Dictionary
