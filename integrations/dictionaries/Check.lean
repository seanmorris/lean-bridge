import Portable

open LeanBridge.Dictionary

inductive Tree where
  | leaf (n : Nat)
  | branch (children : Entries Tree)

def sample : Array (String × Nat) :=
  #[("😀", 42), ("__proto__", 7), ("é", 5), ("é", 4), ("", 8), ("01", 9)]

def expected : Array (String × Nat) :=
  #[("01", 9), ("__proto__", 7), ("é", 4), ("é", 5), ("", 8), ("😀", 42)]

def check : Except String Bool := do
  let a ← ofPairs sample
  let b ← hashOfPairs sample.reverse
  let tree := Tree.branch (← ofPairs #[("first", .leaf 42)])
  let .branch children := tree | return false
  let entries : Array (String × Tree) ← toPairs children
  let some (_, Tree.leaf n) := entries[0]? | return false
  let duplicates := #[("a", 1), ("a", 2)]
  let .error _ := hashOfPairs duplicates | return false
  let .error _ := ofPairs duplicates | return false
  let .error _ := toPairs (Entries.mk duplicates) | return false
  return (← toPairs a) == expected && (← hashToPairs b) == expected && n == 42

#guard (check.toOption == some true)
