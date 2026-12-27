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

-- A fixed block keeps allocation linear without a boxed array per trace.
private def block : ByteArray := ⟨Array.replicate 16384 0⟩

private def fillBlocks : Nat → ByteArray → ByteArray
  | 0, bytes => bytes
  | n + 1, bytes => fillBlocks n (bytes ++ block)

def buffer (size : Nat) : ByteArray :=
  fillBlocks (size / 16384) (block.copySlice 0 (ByteArray.emptyWithCapacity size) 0 (size % 16384))

/-- Write into four fresh zero bytes. Most credits and flags fit in one byte. -/
@[inline] def writeWord (bytes : ByteArray) (offset value : Nat) : ByteArray :=
  let w := value.toUInt32
  if w == 0 then bytes else
    let bytes := bytes.set! offset w.toUInt8
    if w >>> 8 == 0 then bytes else
      let bytes := bytes.set! (offset + 1) (w >>> 8).toUInt8
      if w >>> 16 == 0 then bytes else
        let bytes := bytes.set! (offset + 2) (w >>> 16).toUInt8
        bytes.set! (offset + 3) (w >>> 24).toUInt8

@[inline] def writeRecord (bytes : ByteArray) (pos : Nat) (c : Change) : ByteArray :=
  let bytes := writeWord bytes pos c.status
  let bytes := writeWord bytes (pos + 4) c.state.tokens
  let bytes := writeWord bytes (pos + 8) c.state.last
  let bytes := writeWord bytes (pos + 12) c.available
  let bytes := writeWord bytes (pos + 16) c.refilled
  let bytes := writeWord bytes (pos + 20) (if c.retryAfter.isSome then 1 else 0)
  writeWord bytes (pos + 24) (c.retryAfter.getD 0)

/-- Write the same seven words as runCredits directly into the result buffer. -/
def runPacked (config : Config) (ops : Array Nat) :
    Nat → Nat → Nat → Nat → Nat → ByteArray → ByteArray
  | 0, _, _, _, _, bytes => bytes
  | n + 1, i, pos, tokens, last, bytes =>
    let c := LeanTokenBucket.request config ⟨tokens, last⟩ (ops.getD i 0) (ops.getD (i + 1) 0)
    runPacked config ops n (i + 2) (pos + 28) c.state.tokens c.state.last (writeRecord bytes pos c)

def replay (trace : Trace) : ByteArray :=
  let n := trace.operations.size / 2
  runPacked trace.initial.config trace.operations n 0 0 trace.initial.state.tokens
    trace.initial.state.last (buffer (n * 28))

end RateLimit
