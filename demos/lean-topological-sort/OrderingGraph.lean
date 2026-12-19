import GalleryWords
import TopologicalSort

namespace OrderingGraph
open GalleryWords

structure Graph where
  count : UInt32
  edges : Array Nat

/-- Each consecutive pair of words describes a directed edge. -/
def prepare (count : UInt32) (pairs : ByteArray) : Option Graph := do
  let edges ← unpack pairs
  guard (count.toNat < 1073741824 && edges.size % 2 == 0 && edges.all (· < count.toNat))
  return ⟨count, edges⟩

def solve (g : Graph) : ByteArray :=
  pack (LeanTopologicalSort.solveGraph g.count g.edges)

def solveTotal (g : Graph) : ByteArray :=
  pack (LeanTopologicalSort.solveTotalGraph g.count g.edges)

end OrderingGraph
