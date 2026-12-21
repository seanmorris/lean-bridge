namespace Constraints

structure Interval where
  lo : Nat
  hi : Nat
  ordered : lo ≤ hi

def mkInterval (lo : Nat) (hi : Nat) : Option Interval :=
  if h : lo ≤ hi then some ⟨lo, hi, h⟩ else none

def width (value : Interval) : Nat := value.hi - value.lo

theorem width_accepts (lo : Nat) (hi : Nat) :
    (mkInterval lo hi).isSome = true ↔ lo ≤ hi := by
  unfold mkInterval
  split <;> simp_all

theorem mkInterval_preserves (lo : Nat) (hi : Nat) (value : Interval)
    (h : mkInterval lo hi = some value) :
    value.lo = lo ∧ value.hi = hi := by
  unfold mkInterval at h
  split at h <;> cases h
  simp

structure Percent where
  used : Nat
  bounded : used ≤ 100

def mkPercent (used : Nat) : Option Percent :=
  if h : used ≤ 100 then some ⟨used, h⟩ else none

def remaining (value : Percent) : Nat := 100 - value.used

theorem remaining_accepts (used : Nat) :
    (mkPercent used).isSome = true ↔ used ≤ 100 := by
  unfold mkPercent
  split <;> simp_all

theorem mkPercent_preserves (used : Nat) (value : Percent)
    (h : mkPercent used = some value) :
    value.used = used := by
  unfold mkPercent at h
  split at h <;> cases h
  simp

structure Triple where
  items : Array Nat
  sized : items.size = 3

def mkTriple (items : Array Nat) : Option Triple :=
  if h : items.size = 3 then some ⟨items, h⟩ else none

def sumThree (value : Triple) : Nat := value.items.sum

theorem sumThree_accepts (items : Array Nat) :
    (mkTriple items).isSome = true ↔ items.size = 3 := by
  unfold mkTriple
  split <;> simp_all

theorem mkTriple_preserves (items : Array Nat) (value : Triple)
    (h : mkTriple items = some value) :
    value.items = items := by
  unfold mkTriple at h
  split at h <;> cases h
  simp

structure Entry where
  debits : Array Nat
  credits : Array Nat
  balanced : debits.sum = credits.sum

def mkEntry (debits : Array Nat) (credits : Array Nat) : Option Entry :=
  if h : debits.sum = credits.sum then some ⟨debits, credits, h⟩ else none

def post (value : Entry) : Nat := value.debits.sum

theorem post_accepts (debits : Array Nat) (credits : Array Nat) :
    (mkEntry debits credits).isSome = true ↔ debits.sum = credits.sum := by
  unfold mkEntry
  split <;> simp_all

theorem mkEntry_preserves (debits : Array Nat) (credits : Array Nat) (value : Entry)
    (h : mkEntry debits credits = some value) :
    value.debits = debits ∧ value.credits = credits := by
  unfold mkEntry at h
  split at h <;> cases h
  simp

structure Split where
  budget : Nat
  shares : Array Nat
  exact : shares.sum = budget

def mkSplit (budget : Nat) (shares : Array Nat) : Option Split :=
  if h : shares.sum = budget then some ⟨budget, shares, h⟩ else none

def allocated (value : Split) : Nat := value.shares.sum

theorem allocated_accepts (budget : Nat) (shares : Array Nat) :
    (mkSplit budget shares).isSome = true ↔ shares.sum = budget := by
  unfold mkSplit
  split <;> simp_all

theorem mkSplit_preserves (budget : Nat) (shares : Array Nat) (value : Split)
    (h : mkSplit budget shares = some value) :
    value.budget = budget ∧ value.shares = shares := by
  unfold mkSplit at h
  split at h <;> cases h
  simp

theorem width_recovers_upper (value : Interval) : value.lo + width value = value.hi :=
  Nat.add_sub_of_le value.ordered

theorem remaining_recovers_total (value : Percent) : value.used + remaining value = 100 :=
  Nat.add_sub_of_le value.bounded

theorem sumThree_eq (value : Triple) : sumThree value = value.items.toList.sum := by
  simp [sumThree]

theorem post_matches_credits (value : Entry) : post value = value.credits.sum :=
  value.balanced

theorem allocated_eq_budget (value : Split) : allocated value = value.budget :=
  value.exact

end Constraints
