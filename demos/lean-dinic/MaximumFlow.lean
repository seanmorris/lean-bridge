import GalleryWords
import Dinic

namespace MaximumFlow
open GalleryWords

structure Problem where
  prepared : LeanDinic.Prepared

/-- Validate and snapshot packed 32-bit inputs for repeated queries. -/
def prepare (count source sink : UInt32) (edges : ByteArray) : Option Problem := do
  let edges ← unpack edges
  let p ← LeanDinic.prepareExport count.toNat source.toNat sink.toNat edges
  return ⟨p⟩

def solve (problem : Problem) : ByteArray :=
  pack (LeanDinic.solveExport problem.prepared)

def solveTotal (problem : Problem) : ByteArray :=
  pack (LeanDinic.solveTotalExport problem.prepared)

end MaximumFlow
