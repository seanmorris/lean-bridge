import Rendezvous
namespace Rendezvous

theorem wins (k a : UInt32) (xs : List UInt32) :
    winner k a xs ∈ a :: xs ∧ ∀ x ∈ a :: xs, rank k x ≤ rank k (winner k a xs) := by
  induction xs generalizing a with
  | nil => simp [winner]
  | cons b bs ih =>
    let c := if rank k a < rank k b then b else a
    have ⟨hm, hu⟩ := ih c
    change winner k c bs ∈ _ ∧ ∀ x ∈ _, rank k x ≤ rank k (winner k c bs)
    have hc := hu c (by simp)
    simp only [List.mem_cons] at hm hu ⊢
    have ha : rank k a ≤ rank k c := by unfold c; split <;> omega
    have hb : rank k b ≤ rank k c := by unfold c; split <;> omega
    constructor
    · rcases hm with h | h
      · rw [h]; unfold c; split <;> simp
      · exact .inr (.inr h)
    · rintro x (rfl | rfl | h)
      · exact Nat.le_trans ha hc
      · exact Nat.le_trans hb hc
      · exact hu x (.inr h)

theorem stable (k a b : UInt32) (xs ys : List UInt32)
    (old : winner k a xs ∈ b :: ys) (new : winner k b ys ∈ a :: xs) :
    winner k a xs = winner k b ys := by
  have h := (wins k b ys).2 _ old
  have g := (wins k a xs).2 _ new
  generalize winner k a xs = x at *
  generalize winner k b ys = y at *
  have hx := x.toNat_lt
  have hy := y.toNat_lt
  unfold rank at h g
  apply UInt32.toNat_inj.mp
  omega

theorem remove_only_owner (k a b d : UInt32) (xs ys : List UInt32)
    (removed : ∀ x, x ∈ b :: ys ↔ x ∈ a :: xs ∧ x ≠ d)
    (kept : winner k a xs ≠ d) : winner k a xs = winner k b ys := by
  exact stable k a b xs ys ((removed _).mpr ⟨(wins k a xs).1, kept⟩)
    ((removed _).mp (wins k b ys).1).1

theorem add_only_new (k a b d : UInt32) (xs ys : List UInt32)
    (added : ∀ x, x ∈ b :: ys ↔ x ∈ a :: xs ∨ x = d)
    (changed : winner k a xs ≠ winner k b ys) : winner k b ys = d := by
  exact ((added _).mp (wins k b ys).1).resolve_left fun h =>
    changed (stable k a b xs ys ((added _).mpr (.inl (wins k a xs).1)) h)

theorem exported_owner (keys : Array UInt32) (a : UInt32) (xs : Array UInt32)
    (p : Placement) (h : p ∈ place ⟨library keys, a, xs⟩) :
    p.owner = winner p.key a xs.toList ∧ p.owner ∈ a :: xs.toList := by
  obtain ⟨k, _, rfl⟩ := Array.mem_map.mp h
  exact ⟨rfl, (wins k a xs.toList).1⟩

end Rendezvous
