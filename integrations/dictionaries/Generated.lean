import Derive

open LeanBridge.Dictionary
namespace Fixture

def update (m : Std.HashMap String Nat) : Std.HashMap String Nat :=
  m.insert "value" (m.getD "value" 0 + 1)

inductive Tree where
  | leaf (x : Nat)
  | node (keys : Entries Tree)
  deriving Inhabited

def keep (m : Entries Tree) := m

derive_dictionary hashMap for update as updateWire descriptor updateEvidence
derive_dictionary entries for keep as treeWire descriptor treeEvidence

#guard ((updateWire #[("value", 99), ("a", 3)]).toOption == some #[("a", 3), ("value", 100)])
#guard (updateWire #[("a", 1), ("a", 2)]).toOption.isNone
#guard (treeWire #[("a", .leaf 42), ("a", .leaf 2)]).toOption.isNone
#guard (treeWire #[("a", .node ⟨#[("é", .leaf 1)]⟩)]).toOption.isSome


inductive Payload where
  | branch (items : Array Payload)
  | leaf (n : Nat)

def preserve (m : Entries Payload) := m
derive_dictionary entries for preserve as preserveWire descriptor preserveEvidence
#guard (preserveWire #[("x", .branch #[.leaf 8])]).isOk

end Fixture

namespace Reviewed
derive_dictionary hashMap for Fixture.update as updateWire descriptor updateEvidence reviewed
  r#"{"adapter":"Reviewed.updateWire","declaration":"Fixture.update","duplicates":"reject","key":"String","kind":"lean-bridge-dictionary-projection","order":"unicode-scalar","representation":"Std.HashMap","schemaVersion":1,"value":"Nat"}"#
#guard ((updateWire #[("value", 99)]).toOption == some #[("value", 100)])

/-- error: reviewed dictionary differs from fresh compiler evidence -/
#guard_msgs in
derive_dictionary hashMap for Fixture.update as substitute descriptor changed reviewed
  r#"{"adapter":"Reviewed.substitute","declaration":"Fixture.update","duplicates":"reject","key":"String","kind":"lean-bridge-dictionary-projection","order":"unicode-scalar","representation":"Std.HashMap","schemaVersion":1,"value":"Int"}"#

/-- error: dictionary adapter or descriptor name collision -/
#guard_msgs in
derive_dictionary hashMap for Fixture.update as updateWire descriptor other

/-- error: dictionary adapter or descriptor name collision -/
#guard_msgs in
derive_dictionary hashMap for Fixture.update as both descriptor both

def ordinary (pairs : Array (String × Nat)) := pairs
/-- error: invalid dictionary declaration -/
#guard_msgs in
derive_dictionary entries for ordinary as rawWire descriptor rawEvidence

def malformed (_ : Entries Nat) : Entries Nat := ⟨#[("x", 1), ("x", 2)]⟩
derive_dictionary entries for malformed as malformedWire descriptor malformedEvidence
#guard (malformedWire #[]).toOption.isNone

end Reviewed

/-- Drive both compiler paths from the independent JavaScript fixture.
    The pipe encodes integers as decimal text to preserve the full Nat range. -/
def main : IO Unit := do
  let source ← (← IO.getStdin).getLine
  let pairs ← IO.ofExcept (Lean.Json.parse source >>= Lean.fromJson? (α := Array (String × String)))
  let values ← pairs.mapM fun (key, text) => do
    let some n := text.toNat? | throw (IO.userError "expected a natural number")
    pure (key, n)
  let ordinary ← IO.ofExcept (Fixture.updateWire values)
  let reviewed ← IO.ofExcept (Reviewed.updateWire values)
  unless ordinary == reviewed do throw (IO.userError "projection disagreement")
  IO.println (Lean.toJson (ordinary.map fun (k, n) => (k, toString n))).compress
