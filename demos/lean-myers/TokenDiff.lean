import GalleryWords
import Myers

namespace TokenDiff
open GalleryWords

structure Problem where
  prepared : LeanMyers.Prepared

/-- Validate and snapshot packed 32-bit inputs for repeated queries. -/
def prepare (left right : ByteArray) : Option Problem := do
  let left ← unpack left
  let right ← unpack right
  guard (left.size + right.size <= 4096)
  let p := LeanMyers.prepareExport left right
  return ⟨p⟩

def solve (problem : Problem) : ByteArray :=
  pack (LeanMyers.solveExport problem.prepared)

def solveTotal (problem : Problem) : ByteArray :=
  pack (LeanMyers.solveTotalExport problem.prepared)

end TokenDiff
