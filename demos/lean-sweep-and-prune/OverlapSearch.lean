import GalleryWords
import Sweep

namespace OverlapSearch
open GalleryWords

structure Problem where
  prepared : LeanSweep.Prepared

/-- Validate and snapshot packed 32-bit inputs for repeated queries. -/
def prepare (dimensions axis : UInt32) (bounds : ByteArray) : Option Problem := do
  let bounds ← unpack bounds
  guard (bounds.size <= 6144)
  let signed := bounds.map fun x => if x < 2147483648 then Int.ofNat x else Int.ofNat x - 4294967296
  let p ← LeanSweep.prepareExport signed dimensions.toNat axis.toNat
  return ⟨p⟩

def solve (problem : Problem) : ByteArray :=
  pack (LeanSweep.solveExport problem.prepared)

end OverlapSearch
