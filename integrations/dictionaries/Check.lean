import Verify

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

namespace CompilerChecks
open Lean Meta

structure Lookalike (α : Type) where
  pairs : Array (String × α)

def realMap (a : Std.HashMap String Nat) := a
def recursiveEntries (a : Entries Tree) := a
def rawPairs (a : Array (String × Tree)) := a
def counterfeit (a : Lookalike Tree) := a
def wrongKey (a : Std.HashMap Nat Nat) := a
@[instance_reducible] def constantHash : Hashable String := ⟨fun _ => 0⟩
@[instance_reducible] def falseEq : BEq String := ⟨fun _ _ => false⟩
def wrongHash (a : @Std.HashMap String Nat inferInstance constantHash) := a
def wrongEq (a : @Std.HashMap String Nat falseEq inferInstance) := a

private def inspect (name : Name) (request : Representation) : MetaM (Option Name) := do
  let .forallE _ arg result _ := (← getConstInfo name).type | throwError "expected a function"
  unless arg == result do throwError "expected an identity function"
  let some projection ← observing? (verifyProjection request arg) | return none
  unless projection.representation == request do throwError "representation changed"
  return some projection.valueType.constName!

run_meta do
  unless (← inspect ``realMap .hashMap) == some ``Nat do throwError "expected a String map"
  unless (← inspect ``recursiveEntries .entries) == some ``Tree do throwError "expected a recursive dictionary"
  for name in [``wrongKey, ``wrongHash, ``wrongEq, ``counterfeit, ``rawPairs] do
    for request in [Representation.hashMap, .entries] do
      unless (← inspect name request).isNone do throwError "unexpected authorization {name}"
  unless (← inspect ``realMap .entries).isNone && (← inspect ``recursiveEntries .hashMap).isNone do
    throwError "the author must select the correct representation"

end CompilerChecks
