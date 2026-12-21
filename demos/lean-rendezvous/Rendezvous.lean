namespace Rendezvous

structure Placement where
  key : UInt32
  owner : UInt32
  deriving Inhabited

def mix (x : UInt32) : UInt32 :=
  let a := (x ^^^ (x >>> 16)) * 0x7feb352d
  let b := (a ^^^ (a >>> 15)) * 0x846ca68b
  b ^^^ (b >>> 16)

def score (key id : UInt32) := mix (key ^^^ mix (id + 0x9e3779b9))

def rank (key id : UInt32) := (score key id).toNat * 4294967296 + id.toNat

def winner (key a : UInt32) (ids : List UInt32) : UInt32 :=
  ids.foldl (fun x y => if rank key x < rank key y then y else x) a

structure Library where
  keys : Array UInt32

structure Batch where
  library : Library
  first : UInt32
  others : Array UInt32

def library (keys : Array UInt32) : Library := ⟨keys⟩

def place (batch : Batch) : Array Placement :=
  batch.library.keys.map fun k => ⟨k, winner k batch.first batch.others.toList⟩

end Rendezvous
