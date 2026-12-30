import Std.Data.HashMap.Basic

/-! Typed dictionary adapters. Ordinary arrays never opt in implicitly. -/

namespace LeanBridge
namespace Dictionary

/-- This representation can occur under a recursive inductive. Constructors may
    receive unchecked pairs, so both boundary directions validate uniqueness. -/
structure Entries (α : Type) where
  pairs : Array (String × α)

def canonical (pairs : Array (String × α)) : Except String (Array (String × α)) := do
  let sorted := pairs.mergeSort (fun a b => a.1 ≤ b.1)
  let mut previous : Option String := none
  for (key, _) in sorted do
    if previous == some key then throw ("duplicate dictionary key " ++ key)
    previous := some key
  return sorted

def ofPairs (pairs : Array (String × α)) : Except String (Entries α) := do
  return ⟨← canonical pairs⟩

def toPairs (dict : Entries α) : Except String (Array (String × α)) :=
  canonical dict.pairs

/-- Use the standard String equality and hash instances fixed at this declaration. -/
def hashOfPairs (pairs : Array (String × α)) : Except String (Std.HashMap String α) := do
  let mut result : Std.HashMap String α := {}
  for (key, value) in pairs do
    if result.contains key then throw ("duplicate dictionary key " ++ key)
    result := result.insert key value
  return result

def hashToPairs (dict : Std.HashMap String α) : Except String (Array (String × α)) :=
  canonical dict.toArray

end Dictionary
end LeanBridge
