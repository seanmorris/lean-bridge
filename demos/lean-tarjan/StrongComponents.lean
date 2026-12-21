import GalleryWords
import Tarjan

namespace StrongComponents
open GalleryWords

structure Problem where
  prepared : LeanTarjan.Prepared

/-- Validate and snapshot packed 32-bit inputs for repeated queries. -/
def prepare (count : UInt32) (offsets targets : ByteArray) : Option Problem := do
  let offsets ← unpack offsets
  let targets ← unpack targets
  let p ← LeanTarjan.prepareExport count offsets targets
  return ⟨p⟩

def solve (problem : Problem) : ByteArray :=
  pack (LeanTarjan.solveExport problem.prepared)

def solveTotal (problem : Problem) : ByteArray :=
  pack (LeanTarjan.solveTotalExport problem.prepared)

end StrongComponents
