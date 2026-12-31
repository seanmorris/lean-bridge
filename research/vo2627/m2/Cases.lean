import Corpus
namespace Cases

structure Width (width : Nat) (α : Type) where
  item : α
def width3 (x : Width 3 Nat) := x
def width4 (x : Width 4 Nat) := x
def computed (x : Width (1 + 2) Nat) := x

structure EqBox (α : Type) [BEq α] where
  item : α
def standard (x : EqBox String) := x
@[instance_reducible] def custom : BEq String := ⟨fun _ _ => true⟩
def substituted (x : @EqBox String custom) := x

structure Resource where
  handle : Nat
def hiddenResource (x : Probe.Phantom Resource) := x
def hiddenCallback (x : Probe.Phantom (Nat → Nat)) := x
structure Sibling where
  next : Option Sibling
  invalid : Fin 3
def sibling (x : Sibling) := x
def hiddenChecked (x : Probe.Phantom Probe.CheckedNat) := x
def resultOnly (x : Nat) : Option Probe.CheckedNat := Probe.accept x x
def badChoice (_item _count : Nat) : Option Probe.CheckedNat := none
def openType (α : Type) (x : Probe.Box α) := x
def unapproved := Probe.Box Nat
def concealed (x : unapproved) := x
def nestedBox (x : Probe.Box (Probe.Box Nat)) := x
def ordered (x : Nat × String) (y : String × Nat) := (x,y)

def twice (x y : Probe.CheckedNat) := (x, y)
def oversized (x : Width 65536 Nat) := x
structure WithProof (n : Nat) (_proof : n > 0) where
  item : Nat
def proofArgument (x : WithProof 1 (by decide)) := x
def swapAliases (_x : Probe.A × Probe.B) (y : Probe.B × Probe.A) : Probe.B × Probe.A := y
end Cases
