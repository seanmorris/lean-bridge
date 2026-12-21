import GalleryWords
import TokenBucketCore

namespace RateLimit
open GalleryWords

open LeanTokenBucket

structure Session where
  result : Result

structure Trace where
  initial : Bucket
  operations : Array Nat

private def decode (bytes : ByteArray) : Option (Array Nat) := do
  let ops ← unpack bytes
  guard (ops.size % 2 == 0 && ops.size <= 2000000)
  return ops

def create (capacity rate now : UInt32) : Session :=
  ⟨⟨exportedEmpty capacity.toNat rate.toNat now.toNat, #[]⟩⟩

def request (s : Session) (now cost : UInt32) : Session :=
  ⟨exportedStep s.result.bucket now.toNat cost.toNat⟩

def applyTrace (s : Session) (bytes : ByteArray) : Option Session := do
  let ops ← decode bytes
  return ⟨exportedRun s.result.bucket ops⟩

def snapshot (s : Session) : ByteArray :=
  pack (exportedSnapshot s.result.bucket)

def outcome (s : Session) : ByteArray :=
  pack s.result.output

/-- For traces whose result is larger than the package's 16 MiB copy limit. -/
def page (s : Session) (start : UInt32) : ByteArray :=
  pack (s.result.output.extract start.toNat (start.toNat + 3500000))

def prepare (capacity rate now : UInt32) (bytes : ByteArray) : Option Trace := do
  let ops ← decode bytes
  return ⟨exportedEmpty capacity.toNat rate.toNat now.toNat, ops⟩

def evaluate (trace : Trace) : Session :=
  ⟨exportedRun trace.initial trace.operations⟩

def replay (trace : Trace) : ByteArray :=
  pack (exportedRun trace.initial trace.operations).output

end RateLimit
