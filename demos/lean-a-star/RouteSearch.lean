import GalleryWords
import AStar

namespace RouteSearch
open GalleryWords

structure Problem where
  prepared : LeanAStar.Prepared

/-- Validate and snapshot packed 32-bit inputs for repeated queries. -/
def prepare (count start target : UInt32) (offsets targets weights heuristic : ByteArray) : Option Problem := do
  let offsets ← unpack offsets
  let targets ← unpack targets
  let weights ← unpack weights
  let heuristic ← unpack heuristic
  let p ← LeanAStar.prepareExport count start target offsets targets weights heuristic
  return ⟨p⟩

def solve (problem : Problem) : ByteArray :=
  pack (LeanAStar.solveExport problem.prepared)

def solveTotal (problem : Problem) : ByteArray :=
  pack (LeanAStar.solveTotalExport problem.prepared)

end RouteSearch
