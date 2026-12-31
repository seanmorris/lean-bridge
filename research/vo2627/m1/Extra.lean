import Portable
namespace Probe
structure Base (α : Type) where
  value : α
structure Derived (α : Type) extends Base α where
  count : Nat
abbrev NatBase := Base Nat
abbrev NatChild := Derived Nat
def increment (child : NatChild) : NatChild :=
  { child with count := child.count + 1 }
def pairs (xs : Array (String × Nat)) := xs
end Probe
