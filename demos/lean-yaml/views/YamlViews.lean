import Yaml

/-! A separate resource API. Only snapshot copies a complete subtree.
Children share Lean values with their parent. Updates allocate new immutable containers. -/
namespace YamlViews
open L4YAML.Schema

structure Root where
  value : YamlType
  isStream : Bool

/-- A successful stream has a sequence root, including empty and multi-document streams. -/
def openStream (input : String) : Except String Root :=
  (Yaml.parse input).map fun docs => ⟨.seq docs, true⟩

def kind (r : Root) : String :=
  match r.value with
  | .seq _ => "seq"
  | .map _ => "map"
  | .str _ => "str"
  | .int _ => "int"
  | .bool _ => "bool"
  | .null => "null"
  | .float (.finite _) => "finite"
  | .float (.inf true) => "positiveInfinity"
  | .float (.inf false) => "negativeInfinity"
  | .float .nan => "nan"

def size (r : Root) : Nat :=
  match r.value with
  | .seq xs => xs.size
  | .map xs => xs.size
  | _ => 0

def child (r : Root) (i : Nat) : Option Root :=
  match r.value with
  | .seq xs => xs[i]?.map fun x => ⟨x, false⟩
  | .map xs => xs[i]?.map fun pair => ⟨pair.2, false⟩
  | _ => none

def keyAt (r : Root) (i : Nat) : Option Root :=
  match r.value with
  | .map xs => xs[i]?.map fun pair => ⟨pair.1, false⟩
  | _ => none

private def indexOf (pairs : Array (YamlType × YamlType)) (key : String) :
    Except String (Option Nat) := do
  let mut found := none
  let mut keys : Array String := #[]
  for h : i in [:pairs.size] do
    let .str k := pairs[i].1 | throw "Expected a scalar YAML key"
    keys := keys.push k
    if k == key then found := some i
  let mut previous : Option String := none
  for k in keys.mergeSort do
    if previous == some k then throw "Duplicate YAML key"
    previous := some k
  return found

def lookup (r : Root) (key : String) : Except String (Option Root) := do
  let .map pairs := r.value | throw "Expected a mapping"
  return (← indexOf pairs key).bind (child r)

/-- Bound edits even when a caller inserts a persistent tree into itself repeatedly. -/
private def checked (v : YamlType) (stream : Bool) : Except String Root := do
  let mut todo := [(v, if stream then 0 else 1)]
  let mut bytes := 0
  let budget := Yaml.maxNodes + (if stream then 1 else 0)
  for _ in [:budget] do
    let (node, depth) :: rest := todo | return ⟨v, stream⟩
    todo := rest
    if depth > Yaml.maxDepth then throw "YAML depth limit exceeded"
    match node with
    | .str s => bytes := bytes + s.utf8ByteSize
    | .int n => bytes := bytes + (toString n).utf8ByteSize
    | .map pairs =>
      for (k, x) in pairs do todo := (k, depth+1) :: (x, depth+1) :: todo
    | .seq xs =>
      for x in xs do todo := (x, depth+1) :: todo
    | _ => pure ()
    if bytes > Yaml.maxBytes then throw "YAML byte limit exceeded"
  if todo.isEmpty then return ⟨v, stream⟩
  throw "YAML node limit exceeded"

def withKey (r : Root) (key : String) (replacement : Root) : Except String Root := do
  let .map pairs := r.value | throw "Expected a mapping"
  if replacement.isStream then throw "Expected one value"
  let pair : YamlType × YamlType := (YamlType.str key, replacement.value)
  match ← indexOf pairs key with
  | some i => checked (.map (pairs.setIfInBounds i pair)) false
  | none => checked (.map (pairs.push pair)) false

def withIndex (r : Root) (i : Nat) (replacement : Root) : Except String Root := do
  let .seq xs := r.value | throw "Expected a sequence"
  if replacement.isStream then throw "Expected one value"
  if h : i < xs.size then return ← checked (.seq (xs.set i replacement.value)) r.isStream
  throw "Index out of bounds"

def snapshot (r : Root) : YamlType := r.value

end YamlViews
