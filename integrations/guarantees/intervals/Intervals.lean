namespace Intervals

structure Interval where
  lo : Nat
  hi : Nat
  ordered : lo ≤ hi

/-- Keep the endpoints if they are in order. Otherwise reject the pair. -/
def make (lo hi : Nat) : Option Interval :=
  if h : lo ≤ hi then some ⟨lo, hi, h⟩ else none

/-- If make returns none, tell the caller which endpoint to check. -/
def make.rejection : String × String := ("interval.reversed", "hi")

/-- Return the distance between the endpoints. Equal endpoints give zero. -/
def width (value : Interval) : Nat := value.hi - value.lo

/-- Measure each interval, keeping the rows in their original order. -/
def widths (rows : Array (Array Interval)) : Array (Array Nat) :=
  rows.map fun row => row.map width

-- Each definition is a question about a function. Each theorem answers
-- that question for the particular function we plan to ship.

def Ordered (build : Nat → Nat → Option Interval) : Prop :=
  ∀ lo hi i, build lo hi = some i → i.lo ≤ i.hi

theorem ordered : Ordered make := by
  intro _ _ i _
  exact i.ordered

def AcceptsExactly (build : Nat → Nat → Option Interval) : Prop :=
  ∀ lo hi, (build lo hi).isSome = true ↔ lo ≤ hi

theorem accepts : AcceptsExactly make := by
  intro lo hi
  unfold make
  split <;> simp_all

def KeepsEndpoints (build : Nat → Nat → Option Interval) : Prop :=
  ∀ lo hi i, build lo hi = some i → i.lo = lo ∧ i.hi = hi

theorem keeps : KeepsEndpoints make := by
  intro lo hi i accepted
  unfold make at accepted
  split at accepted
  · cases accepted
    exact ⟨rfl, rfl⟩
  · contradiction

def MeasuresDistance (measure : Interval → Nat) : Prop :=
  ∀ i, i.lo + measure i = i.hi

theorem distance : MeasuresDistance width := by
  intro i
  exact Nat.add_sub_of_le i.ordered

-- Try this in Lean before reading the proofs below.
-- A bug replaces every accepted interval with [0, 0].
def eraseEndpoints (lo hi : Nat) : Option Interval :=
  if lo ≤ hi then some ⟨0, 0, Nat.le_refl 0⟩ else none

#guard (make 3 10).map width == some 7
#guard (eraseEndpoints 3 10).map width == some 0

-- The buggy version passes the first two tests for every pair!
example : Ordered eraseEndpoints := by
  intro _ _ i _
  exact i.ordered

example : AcceptsExactly eraseEndpoints := by
  intro lo hi
  unfold eraseEndpoints
  split <;> simp_all

-- A single pair is enough to disprove the third guarantee.
example : ¬ KeepsEndpoints eraseEndpoints := by
  intro keepsBoth
  have impossible : 0 = 3 :=
    (keepsBoth 3 10 ⟨0, 0, Nat.le_refl 0⟩ rfl).1
  contradiction

end Intervals
