import Portable
open LeanBridge.Dictionary
namespace Probe

structure Chain (α : Type) where
  item : α
  tail : Option (Chain α)

abbrev NatChain := Chain Nat
abbrev TextChain := Chain String
def natChain (x : NatChain) := x
def textChain (x : TextChain) := x
def directChain (x : Chain Nat) := x

structure Children (α : Type) where
  items : Array α
inductive Outline where
  | tip (n : Nat)
  | node (children : Children Outline)
def outline (x : Outline) := x

inductive Tree where
  | leaf (n : Nat)
  | children (xs : Array Tree)
def tree (x : Tree) := x
abbrev TreeEntries := Entries Tree
def entries (x : TreeEntries) := x
namespace Nested
inductive Tree where
  | leaf (n : Nat)
  | branch (children : Entries Tree)
def nested (x : Tree) := x
end Nested

structure Box (α : Type) where
  item : α
structure Phantom (α : Type) where
  count : Nat
abbrev TreeBox := Box Tree
abbrev TreeTag := Phantom Tree
def box (x : TreeBox) := x
def phantom (x : TreeTag) := x

mutual
  structure Even where
    next : Option Odd
  structure Odd where
    next : Option Even
end
def both (x : Even) := x

mutual
  structure Left (α : Type) where
    value : α
    next : Option (Right α)
  structure Right (α : Type) where
    next : Option (Left α)
end
abbrev LeftNat := Left Nat
abbrev RightNat := Right Nat
def left (x : LeftNat) := x
def right (x : RightNat) := x

structure Parent (α : Type) where
  payload : α
structure Child (α : Type) extends Parent α where
  next : Option (Child α)
abbrev NatParent := Parent Nat
abbrev NatChild := Child Nat
def inherited (x : NatChild) := x

abbrev A := Box Nat
abbrev B := Box Nat
structure Derived (α : Type) extends Box α where
  flag : Bool
abbrev Ambiguous := Derived Nat
def first (x : A) := x
def second (x : B) := x
def repeated (x y : A) : A × A := (x, y)
def ambiguous (x : Ambiguous) := x
def bare (x : Box Nat) := x
abbrev Hidden := Phantom (Option (Fin 3))
def hidden (x : Hidden) := x

structure Checked (α : Type) where
  item : α
  count : Nat
  positive : count > 0
abbrev CheckedNat := Checked Nat
def accept (item count : Nat) : Option CheckedNat :=
  if h : count > 0 then some ⟨item, count, h⟩ else none
def checked (x : CheckedNat) := x
def unchecked (x : CheckedNat) := x
def nestedChecked (x : Array CheckedNat) := x
#guard (accept 5 0).isNone && (accept 5 1).isSome

-- An indexed family cannot be treated as a uniform backedge.
inductive Indexed : Nat → Type where
  | endChain : Indexed 0
  | more {n : Nat} (rest : Indexed n) : Indexed (n+1)
def indexed (x : Indexed 2) := x
end Probe
