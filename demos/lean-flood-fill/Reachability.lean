import GalleryWords
import FloodFillCore

namespace Reachability
open GalleryWords

structure Problem where
  count : UInt32
  start : UInt32
  offsets : Array Nat
  targets : Array Nat
  allowed : Array Nat
  requirements : Array Nat
  grants : Array Nat
  initial : Array Nat
  limit : UInt32

private def graph (source : UInt32) (offsets targets allowed : Array Nat) : Bool :=
  let n := allowed.size
  n < 2147483648 && source.toNat < n && offsets.size == n+1 &&
    offsets[0]! == 0 && offsets.back! == targets.size &&
    (Array.range n).all (fun i => offsets[i]! <= offsets[i+1]!) &&
    targets.all (fun t => t < n)

/-- Find the reachable vertices of a directed graph. -/
def reach (start : UInt32) (rows edges permitted enabled : ByteArray) : Option ByteArray := do
  let offsets ← unpack rows
  let targets ← unpack edges
  let allowed ← unpack permitted
  let flags ← unpack enabled
  guard (graph start offsets targets allowed && flags.size == targets.size)
  return pack (LeanFloodFill.solveCsr allowed.size.toUInt32 start offsets targets flags allowed)

/-- Snapshot a graph with reusable capabilities. The limit denotes no requirement or grant. -/
def prepare (start limit : UInt32) (rows edges permitted gates pickups keys : ByteArray) :
    Option Problem := do
  let offsets ← unpack rows
  let targets ← unpack edges
  let allowed ← unpack permitted
  let requirements ← unpack gates
  let grants ← unpack pickups
  let initial ← unpack keys
  guard (graph start offsets targets allowed && limit.toNat < 2147483648 &&
    requirements.size == targets.size && grants.size == allowed.size &&
    requirements.all (· <= limit.toNat) && grants.all (· <= limit.toNat) &&
    initial.all (· < limit.toNat))
  return ⟨allowed.size.toUInt32, start, offsets, targets, allowed, requirements, grants, initial, limit⟩

/-- Return the vertex count, reachable vertices, then the final capabilities. -/
def closure (p : Problem) : ByteArray :=
  pack (LeanFloodFill.solveCapabilityCsr p.count p.limit p.start p.offsets p.targets
    p.requirements p.allowed p.grants p.initial)

end Reachability
