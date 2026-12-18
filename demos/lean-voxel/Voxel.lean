namespace Voxel

-- A ray joins voxel centers. Time is scaled by twice the product of
-- the three nonzero axis lengths (replace zero factors by one).
def delta (a b : Nat) := max a b - min a b

def ticks (n stride : Nat) := (List.range n).map fun i => (2*i+1)*stride

def merge (a b : List Nat) := List.merge a b (fun x y => decide (x ≤ y))

-- Earlier axes own simultaneous events. All axes advance at that instant.
def joinTicks (a b c : List Nat) :=
  merge a (merge (b.filter fun t => !a.contains t)
    (c.filter fun t => !a.contains t && !b.contains t))

def coord (a b stride t : Nat) :=
  let offset := (t + stride) / (2 * stride)
  if a = b then a else if a < b then a + offset else a - offset

def visits (x y z u v w : Nat) : List (Nat × Nat) :=
  let a := delta x u
  let b := delta y v
  let c := delta z w
  let p := max b 1 * max c 1
  let q := max a 1 * max c 1
  let r := max a 1 * max b 1
  (0 :: joinTicks (ticks a p) (ticks b q) (ticks c r)).map fun t =>
    (t, coord x u p t + 256 * coord y v q t + 65536 * coord z w r t)

structure Cursor where
  remaining : IO.Ref (List (Nat × Nat))

def trace (x y z u v w : UInt8) : EIO String Cursor := do
  if x == u && y == v && z == w then throw "Choose distinct endpoints"
  return ⟨← IO.mkRef (visits x.toNat y.toNat z.toNat u.toNat v.toNat w.toNat)⟩

def next (c : Cursor) : EIO String (Option UInt32) := do
  match ← c.remaining.get with
  | [] => return none
  | (_, key) :: rest =>
    c.remaining.set rest
    return some key.toUInt32

def finish (c : Cursor) : BaseIO Unit := c.remaining.set []

end Voxel
