import GalleryWords
import LruCore

namespace RecentItems
open GalleryWords

open LeanLRU

structure Session where
  result : Result

structure Trace where
  initial : Cache Nat Nat
  operations : Array Nat

private def decode (bytes : ByteArray) : Option (Array Nat) := do
  let ops ← unpack bytes
  guard (ops.size % 3 == 0 && ops.size <= 3000000)
  guard ((Array.range (ops.size / 3)).all fun i => ops[3*i]! <= 1)
  return ops

def create (capacity : UInt32) : Session :=
  ⟨⟨exportedEmpty capacity.toNat, #[]⟩⟩

def lookup (s : Session) (key : UInt32) : Session :=
  ⟨exportedGet s.result.cache key.toNat⟩

def insert (s : Session) (key value : UInt32) : Session :=
  ⟨exportedPut s.result.cache key.toNat value.toNat⟩

def applyTrace (s : Session) (bytes : ByteArray) : Option Session := do
  let ops ← decode bytes
  return ⟨exportedRun s.result.cache ops⟩

def snapshot (s : Session) : ByteArray :=
  pack (exportedSnapshot s.result.cache)

def outcome (s : Session) : ByteArray :=
  pack s.result.output

def prepare (capacity : UInt32) (bytes : ByteArray) : Option Trace := do
  let ops ← decode bytes
  return ⟨exportedEmpty capacity.toNat, ops⟩

def replay (trace : Trace) : ByteArray :=
  pack (exportedRun trace.initial trace.operations).output

end RecentItems
