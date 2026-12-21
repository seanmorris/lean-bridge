namespace Life

-- Row-major coordinates. Cells outside this finite board stay dead.
def cell (b : ByteArray) (w h : Nat) (x y : Int) : Nat :=
  if x < 0 ∨ y < 0 ∨ x ≥ w ∨ y ≥ h then 0
  else (b[y.toNat * w + x.toNat]?.getD 0).toNat

def neighbors (b : ByteArray) (w h : Nat) (x y : Int) : Nat :=
  let c := cell b w h
  c (x-1) (y-1) + c x (y-1) + c (x+1) (y-1) +
  c (x-1) y                 + c (x+1) y +
  c (x-1) (y+1) + c x (y+1) + c (x+1) (y+1)

def rule (alive n : Nat) : UInt8 :=
  if n = 3 ∨ (alive = 1 ∧ n = 2) then 1 else 0

-- Each entry reads only the old board, never a partially updated row.
def generation (b : ByteArray) (w h : Nat) : ByteArray :=
  ⟨Array.ofFn fun i : Fin b.size =>
    let x := (i.val % w : Nat)
    let y := (i.val / w : Nat)
    rule b[i.val].toNat (neighbors b w h x y)⟩

def step (width height : UInt16) (cells : ByteArray) : EIO String ByteArray :=
  if width = 0 ∨ height = 0 ∨ cells.size ≠ width.toNat * height.toNat then
    throw "Expected a nonempty rectangle"
  else if cells.data.all (· ≤ 1) then
    pure (generation cells width.toNat height.toNat)
  else throw "Cells must be zero or one"

end Life
