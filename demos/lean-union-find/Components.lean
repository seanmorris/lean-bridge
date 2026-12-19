import GalleryWords
import UnionFindCore

namespace Components
open GalleryWords

structure Graph where
  count : UInt32
  edges : Array Nat

/-- Each consecutive pair of words describes an undirected link. -/
def prepare (count : UInt32) (pairs : ByteArray) : Option Graph := do
  let edges ← unpack pairs
  guard (count.toNat < 1073741824 && edges.size % 2 == 0 && edges.all (· < count.toNat))
  return ⟨count, edges⟩

def solve (g : Graph) : ByteArray :=
  pack (LeanUnionFind.solvePartition g.count g.edges)

def inspectGraph (g : Graph) : ByteArray :=
  pack (LeanUnionFind.solvePartitionDebug g.count g.edges)

/-- Evaluate packed (opcode, endpoint, endpoint) triples. -/
def run (count : UInt32) (stream : ByteArray) : Option ByteArray := do
  let ops ← unpack stream
  guard (count.toNat < 1073741824 && LeanUnionFind.operationsValid count.toNat ops)
  return pack (LeanUnionFind.solveOperations count ops)

end Components
