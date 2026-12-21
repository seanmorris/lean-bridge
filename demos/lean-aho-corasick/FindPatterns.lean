import GalleryWords
import AhoCorasickCore

namespace FindPatterns
open GalleryWords

structure Matcher where
  machine : LeanAhoCorasick.Machine

private def values (bytes : ByteArray) : Array Nat :=
  bytes.data.map UInt8.toNat

def prepare (rows tokens : ByteArray) : Option Matcher := do
  let offsets ← unpack rows
  guard (offsets.size >= 2 && offsets[0]! == 0 && offsets.back! == tokens.size &&
    (Array.range (offsets.size - 1)).all fun i => offsets[i]! < offsets[i+1]!)
  let machine := LeanAhoCorasick.compileBytes offsets (values tokens)
  guard (LeanAhoCorasick.machineValidBytes machine == 1)
  return ⟨machine⟩

def scan (matcher : Matcher) (text : ByteArray) : ByteArray :=
  pack (LeanAhoCorasick.scanBytes matcher.machine (values text))

end FindPatterns
