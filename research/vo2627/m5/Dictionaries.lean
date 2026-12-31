import Cases
open LeanBridge.Dictionary

namespace Selected

-- Real closed user operations. The copy exports in Corpus are untouched.
def hashTrees (x : Std.HashMap String Probe.Tree) := x
def entryTrees (x : Entries Probe.Tree) := x
def nestedTrees (x : Probe.Nested.Tree) := x

-- Deliberately invalid results must never reach the caller.
def badEntries (_ : Entries Probe.Tree) : Entries Probe.Tree :=
  ⟨#[("", .leaf 3), ("", .leaf 4)]⟩

def badNested (x : Probe.Nested.Tree) : Probe.Nested.Tree :=
  .branch ⟨#[("outer", .branch ⟨#[("dup", x), ("dup", .leaf 0)]⟩)]⟩

namespace Wire

def hashTrees (x : Probe.TreeEntries) : Option Probe.TreeEntries := do
  let unique ← (canonical x.pairs).toOption
  let arg ← (hashOfPairs unique).toOption
  return ⟨← (hashToPairs (Selected.hashTrees arg)).toOption⟩

private def entries (op : Entries Probe.Tree → Entries Probe.Tree)
    (x : Probe.TreeEntries) : Option Probe.TreeEntries := do
  let arg ← (ofPairs x.pairs).toOption
  return ⟨← (toPairs (op arg)).toOption⟩

def entryTrees (x : Probe.TreeEntries) := entries Selected.entryTrees x
def badEntries (x : Probe.TreeEntries) := entries Selected.badEntries x

-- Fuel is an extra termination witness. Native graph checks already account
-- for every intermediate wrapper, tuple and array against the 128 limit.
private def walk (input : Bool) : Nat → Probe.Nested.Tree → Option Probe.Nested.Tree
  | 0, _ => none
  | _ + 1, .leaf n => some (.leaf n)
  | fuel + 1, .branch children => do
    let pairs ← if input then do
        let dict ← (ofPairs children.pairs).toOption
        pure dict.pairs
      else (toPairs children).toOption
    let result ← pairs.mapM fun (k, t) => do pure (k, ← walk input fuel t)
    return .branch ⟨result⟩

private def nested (op : Probe.Nested.Tree → Probe.Nested.Tree)
    (x : Probe.Nested.Tree) : Option Probe.Nested.Tree := do
  let arg ← walk true 129 x
  walk false 129 (op arg)

def nestedTrees (x : Probe.Nested.Tree) := nested Selected.nestedTrees x
def badNested (x : Probe.Nested.Tree) := nested Selected.badNested x

end Wire
end Selected
