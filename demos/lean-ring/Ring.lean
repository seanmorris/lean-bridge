namespace Ring

structure Buffer (α : Type) where
  slots : Array α
  head : Nat
  size : Nat

def atAge [Inhabited α] (b : Buffer α) (i : Nat) : α :=
  b.slots[(b.head + i) % b.slots.size]?.getD default

def insert (b : Buffer α) (x : α) : Buffer α :=
  let n := b.slots.size
  let h := (b.head + n - 1) % n
  ⟨b.slots.setIfInBounds h x, h, min n (b.size + 1)⟩

def trim [Inhabited α] (b : Buffer α) (skip cap : Nat) : Buffer α :=
  ⟨Array.ofFn fun i : Fin cap => atAge b (skip + i.val), 0, min cap (b.size - skip)⟩

structure History where
  buf : Buffer String

structure Frame where
  state : History
  size : UInt32
  head : UInt32

def frame (b : Buffer String) : Frame := ⟨⟨b⟩, b.size.toUInt32, b.head.toUInt32⟩
def create (capacity : UInt16) : Frame :=
  frame ⟨Array.replicate capacity.toNat "", 0, 0⟩
def push (state : History) (value : String) : Frame := frame (insert state.buf value)
def read (state : History) (age : UInt16) : Option String :=
  if age.toNat < state.buf.size then some (atAge state.buf age.toNat) else none
def edit (state : History) (skip capacity : UInt16) : Frame :=
  frame (trim state.buf skip.toNat capacity.toNat)

end Ring
