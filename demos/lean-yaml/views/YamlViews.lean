import Yaml

/-! A separate resource API. Only snapshot copies a complete subtree.
Children share Lean values with their parent. Updates allocate new immutable containers. -/
namespace YamlViews
open L4YAML.Schema

private abbrev Positions := Array (Array (String × Nat))

private def bucket (key : String) (count : Nat) : Nat := (hash key % count.toUInt64).toNat

/-- Validate the entire mapping on first named access. Complex keys still take
precedence over duplicates, even when the duplicate comes first. -/
private def buildIndex (pairs : Array (YamlType × YamlType)) : Except String Positions := do
  let mut positions : Positions := Array.replicate pairs.size #[]
  for h : i in [:pairs.size] do
    let .str k := pairs[i].1 | throw "Expected a scalar YAML key"
    positions := positions.modify (bucket k pairs.size) fun xs => xs.push (k, i)
  -- Sorting only collisions keeps validation bounded for adversarial keys.
  for i in [:positions.size] do
    let some xs := positions[i]? | continue
    if xs.size < 2 then continue
    let sorted := xs.mergeSort fun a b => a.1 <= b.1
    let mut previous : Option String := none
    for (k, _) in sorted do
      if previous == some k then throw "Duplicate YAML key"
      previous := some k
    positions := positions.setIfInBounds i sorted
  return positions

structure Root where
  value : YamlType
  isStream : Bool
  private positions : Thunk (Except String Positions)

private def root (value : YamlType) (isStream := false) : Root :=
  let positions := match value with
    | .map pairs => Thunk.mk fun _ => buildIndex pairs
    | _ => Thunk.pure (.error "Expected a mapping")
  ⟨value, isStream, positions⟩

/-- A successful stream has a sequence root, including empty and multi-document streams. -/
def openStream (input : String) : Except String Root :=
  (Yaml.parse input).map fun docs => root (.seq docs) true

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
  | .seq xs => xs[i]?.map fun x => root x
  | .map xs => xs[i]?.map fun pair => root pair.2
  | _ => none

def keyAt (r : Root) (i : Nat) : Option Root :=
  match r.value with
  | .map xs => xs[i]?.map fun pair => root pair.1
  | _ => none

private def indexOf (r : Root) (key : String) : Except String (Option Nat) := do
  let positions ← r.positions.get
  if positions.isEmpty then return none
  let some xs := positions[bucket key positions.size]? | return none
  return (xs.binSearch (key, 0) fun a b => a.1 < b.1).map Prod.snd

def lookup (r : Root) (key : String) : Except String (Option Root) := do
  return (← indexOf r key).bind (child r)

/-- Bound edits even when a caller inserts a persistent tree into itself repeatedly. -/
private def checked (v : YamlType) (stream : Bool) : Except String Root := do
  let mut todo := [(v, if stream then 0 else 1)]
  let mut bytes := 0
  let budget := Yaml.maxNodes + (if stream then 1 else 0)
  for _ in [:budget] do
    let (node, depth) :: rest := todo | return root v stream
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
  if todo.isEmpty then return root v stream
  throw "YAML node limit exceeded"

def withKey (r : Root) (key : String) (replacement : Root) : Except String Root := do
  let .map pairs := r.value | throw "Expected a mapping"
  if replacement.isStream then throw "Expected one value"
  let pair : YamlType × YamlType := (YamlType.str key, replacement.value)
  match ← indexOf r key with
  | some i => checked (.map (pairs.setIfInBounds i pair)) false
  | none => checked (.map (pairs.push pair)) false

def withIndex (r : Root) (i : Nat) (replacement : Root) : Except String Root := do
  let .seq xs := r.value | throw "Expected a sequence"
  if replacement.isStream then throw "Expected one value"
  if h : i < xs.size then return ← checked (.seq (xs.set i replacement.value)) r.isStream
  throw "Index out of bounds"

def snapshot (r : Root) : YamlType := r.value

end YamlViews
