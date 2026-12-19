import DijkstraCore

namespace ShortestPath

/-- Immutable, validated compressed sparse rows for repeated shortest-path queries. -/
structure Network where
  offsets : Array Nat
  targets : Array Nat
  weights : Array Nat
  maximum : UInt32

private def validate (offsets targets weights : Array Nat) : Option Network := Id.run do
  if offsets.size < 2 || offsets[0]! != 0 || targets.size != weights.size ||
      offsets.back! != targets.size then return none
  let count := offsets.size - 1
  let mut seen := Array.replicate count 0
  let mut maximum := 0
  for vertex in [:count] do
    let first := offsets[vertex]!
    let last := offsets[vertex + 1]!
    if first > last || last > targets.size then return none
    for i in [first:last] do
      let v := targets[i]!
      if v >= count || seen[v]! == vertex + 1 then return none
      seen := seen.set! v (vertex + 1)
      maximum := max maximum weights[i]!
  return some ⟨offsets, targets, weights, maximum.toUInt32⟩

/-- Prepare a graph once and reuse it for multiple queries. -/
def prepare (offsets targets weights : Array UInt32) : Option Network :=
  validate (offsets.map UInt32.toNat) (targets.map UInt32.toNat) (weights.map UInt32.toNat)

/-- Decode a packed little-endian vector, only after checking the length. -/
private def words (bytes : ByteArray) : Array Nat := Id.run do
  let mut result := Array.emptyWithCapacity (bytes.size / 4)
  for i in [:bytes.size / 4] do
    let p := i * 4
    result := result.push (bytes[p]!.toUInt32 ||| (bytes[p+1]!.toUInt32 <<< 8) |||
      (bytes[p+2]!.toUInt32 <<< 16) ||| (bytes[p+3]!.toUInt32 <<< 24)).toNat
  return result

/-- Bulk transfer for applications already storing CSR data in typed buffers. -/
def prepareBytes (offsets targets weights : ByteArray) : Option Network :=
  if offsets.size % 4 != 0 || targets.size % 4 != 0 || weights.size != targets.size then none
  else validate (words offsets) (words targets) (words weights)

def query (g : Network) (start target : UInt32) : Array UInt32 :=
  (LeanDijkstra.solveCsr (g.offsets.size - 1).toUInt32 start target g.maximum
    g.offsets g.targets g.weights).map Nat.toUInt32

end ShortestPath
