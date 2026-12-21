import Discount

namespace Discount

-- At most one minor unit of coupon can be consumed per eligible minor unit.
theorem quota_step (coupon total rest w : Nat) (budget : coupon ≤ total) :
    quota coupon total rest ≤ quota coupon total (w + rest) ∧
    quota coupon total (w + rest) ≤ quota coupon total rest + w := by
  unfold quota
  constructor
  · exact Nat.div_le_div_right (Nat.mul_le_mul_left _ (by omega))
  by_cases h : total = 0
  · simp [h]
  rw [← Nat.add_mul_div_right _ _ (show 0 < total by omega)]
  apply Nat.div_le_div_right
  rw [Nat.mul_add, Nat.mul_comm coupon w]
  have := Nat.mul_le_mul_left w budget
  omega

-- Each output corresponds to the input in that position, including free
-- and ineligible items. The remainder fixes its discount, even on ties.
def Spec (coupon total : Nat) : List Item → List Line → Prop
  | [], [] => True
  | i :: xs, l :: ls =>
    let rest := (xs.map weight).sum
    l.id = i.id ∧ l.quantity = i.quantity ∧
    l.discount + quota coupon total rest = quota coupon total (weight i + rest) ∧
    l.discount ≤ weight i ∧ l.paid + l.discount = gross i ∧
    Spec coupon total xs ls
  | _, _ => False

theorem distribute_spec (coupon total : Nat) (budget : coupon ≤ total) (xs : List Item) :
    let ls := distribute coupon total xs (xs.map weight).sum
    Spec coupon total xs ls ∧
    (ls.map Line.discount).sum = quota coupon total (xs.map weight).sum ∧
    (ls.map Line.paid).sum + (ls.map Line.discount).sum = (xs.map gross).sum := by
  induction xs with
  | nil => simp [distribute, Spec, quota]
  | cons i xs ih =>
    have step := quota_step coupon total (xs.map weight).sum (weight i) budget
    have cap : weight i ≤ gross i := by unfold weight; split <;> simp
    simp only [List.map_cons, List.sum_cons, distribute, Nat.add_sub_cancel_left, Spec]
    obtain ⟨hs, hd, hp⟩ := ih
    refine ⟨⟨trivial, trivial, ?_, ?_, ?_, hs⟩, ?_, ?_⟩ <;> omega

theorem allocation_exact (o : Order) (a : Allocation) (ok : allocateDiscount o = .ok a) :
    a.currency = o.currency ∧ Spec o.discount (eligibleTotal o) o.items.toList a.lines.toList ∧
    (a.lines.toList.map Line.discount).sum = o.discount ∧
    (a.lines.toList.map Line.paid).sum + o.discount = (o.items.toList.map gross).sum := by
  simp only [allocateDiscount] at ok
  split at ok
  · contradiction
  split at ok
  · contradiction
  next h =>
    cases ok
    have bound := Nat.le_of_not_gt h
    have exactQuota : quota o.discount (eligibleTotal o) (eligibleTotal o) = o.discount := by
      unfold quota
      by_cases zero : eligibleTotal o = 0
      · have : o.discount = 0 := by omega
        simp [this]
      exact Nat.mul_div_cancel _ (by omega)
    obtain ⟨hs, hd, hp⟩ := distribute_spec o.discount (eligibleTotal o) bound o.items.toList
    rw [show quota o.discount (eligibleTotal o) (o.items.toList.map weight).sum = _ from exactQuota] at hd
    rw [hd] at hp
    simpa [eligibleTotal] using And.intro (rfl : o.currency = o.currency) (And.intro hs (And.intro hd hp))

theorem validate_iff (o : Order) (a : Allocation) :
    validateAllocation o a = true ↔ allocateDiscount o = .ok a := by
  cases h : allocateDiscount o <;> simp [validateAllocation, h, eq_comm]

theorem entitlement_mono (l : Line) {a b : Nat} (h : a ≤ b) :
    entitlement l a ≤ entitlement l b :=
  Nat.div_le_div_right (Nat.mul_le_mul_left _ h)

theorem entitlement_bound (l : Line) {count : Nat} (h : count ≤ l.quantity) :
    entitlement l count ≤ l.paid := by
  apply Nat.div_le_of_le_mul
  rw [Nat.mul_comm l.quantity]
  exact Nat.mul_le_mul_left _ h

theorem advance_exact (l : Line) (previous target : Nat) :
    entitlement l previous + (advance l previous target).amount =
      entitlement l (advance l previous target).returned := by
  have := entitlement_mono l (Nat.le_max_left previous target)
  simp only [advance]
  omega

theorem repeated_return (l : Line) (previous target : Nat) (old : target ≤ previous) :
    (advance l previous target).amount = 0 ∧
    (advance l previous target).returned = previous := by
  simp [advance, Nat.max_eq_left old]

theorem prepared_equivalent (o : Order) (a : Allocation) (c : Checkout)
    (ok : prepare o a = .ok c) (r : ReturnRequest) :
    c.allocation = a ∧ allocateDiscount o = .ok a ∧
    refundPrepared c r = calculateRefund o a r := by
  have same : refundPrepared c r = calculateRefund o a r := by
    rw [calculateRefund, ok]
    rfl
  unfold prepare at ok
  split at ok
  next valid =>
    cases ok
    exact ⟨rfl, (validate_iff o a).mp valid, same⟩
  · contradiction

theorem refund_checked (o : Order) (a : Allocation) (r : ReturnRequest) (f : Refund)
    (ok : calculateRefund o a r = .ok f) :
    allocateDiscount o = .ok a ∧
    ∃ l, a.lines.toList.find? (fun l => l.id == r.id) = some l ∧
      f = advance l r.previous r.target ∧ f.returned ≤ l.quantity ∧
      entitlement l r.previous + f.amount = f.cumulative ∧ f.cumulative ≤ l.paid := by
  simp [calculateRefund, prepare] at ok
  split at ok
  next valid =>
    refine ⟨(validate_iff o a).mp valid, ?_⟩
    change refundPrepared ⟨a⟩ r = .ok f at ok
    simp only [refundPrepared] at ok
    split at ok
    · contradiction
    next l found =>
      split at ok
      · contradiction
      next bounds =>
        cases ok
        simp at bounds
        have cap : max r.previous r.target ≤ l.quantity := by omega
        exact ⟨l, found, rfl, cap, advance_exact l _ _, entitlement_bound l cap⟩
  · contradiction

-- A backend must carry forward the returned count for this order and line.
-- No assumption about the order or uniqueness of incoming requests is needed.
inductive History (o : Order) (a : Allocation) (id : UInt32) : Nat → Nat → Prop where
  | start : History o a id 0 0
  | step {previous sum target : Nat} {result : Refund}
      (past : History o a id previous sum)
      (ok : calculateRefund o a ⟨id, previous, target⟩ = .ok result) :
      History o a id result.returned (sum + result.amount)

theorem refunds_bounded (o : Order) (a : Allocation) (id : UInt32) (l : Line)
    (found : a.lines.toList.find? (fun l => l.id == id) = some l)
    (count sum : Nat) (history : History o a id count sum) :
    sum = entitlement l count ∧ sum ≤ l.paid := by
  induction history with
  | start => simp [entitlement]
  | step past ok ih =>
    obtain ⟨_, line, selected, rfl, _, exactSum, cap⟩ := refund_checked _ _ _ _ ok
    have : line = l := Option.some.inj (selected.symm.trans found)
    subst line
    rw [ih.1, exactSum]
    exact ⟨rfl, cap⟩

theorem full_return (l : Line) (positive : 0 < l.quantity) :
    entitlement l l.quantity = l.paid := Nat.mul_div_cancel _ positive

end Discount
