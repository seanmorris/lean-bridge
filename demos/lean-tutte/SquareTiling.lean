import GalleryWords
import TutteCore

namespace SquareTiling
open GalleryWords

structure Certificate where
  report : Array Nat

def check (width height : UInt32) (junctions records : ByteArray) : Option Certificate := do
  let levels ← unpack junctions
  let squares ← unpack records
  guard (width > 0 && height > 0 && width <= 256 && height <= 256 &&
    levels.size >= 2 && levels.size <= 26 && squares.size > 0 &&
    squares.size % 5 == 0 && squares.size <= 60 &&
    levels.all (· <= 256) && squares.all (· <= 256))
  return ⟨LeanTutte.checkExport width.toNat height.toNat levels squares⟩

def flags (certificate : Certificate) : ByteArray := pack certificate.report

end SquareTiling
