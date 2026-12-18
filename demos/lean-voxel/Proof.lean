import Voxel
namespace Voxel

theorem crossing (a b c : List Nat) (t : Nat) :
    t ∈ joinTicks a b c ↔ t ∈ a ∨ t ∈ b ∨ t ∈ c := by
  simp [joinTicks, merge, List.mem_merge]
  grind

theorem axis (n p t : Nat) :
    t ∈ ticks n p ↔ ∃ i < n, (2*i+1)*p = t := by simp [ticks]

theorem ordered_merge (a b : List Nat) (ha : a.Pairwise (· ≤ ·)) (hb : b.Pairwise (· ≤ ·)) :
    (merge a b).Pairwise (· ≤ ·) := by
  have h := List.pairwise_merge (le := fun x y : Nat => decide (x ≤ y))
    (by simp; intros; omega) (by simp; intros; omega) a b (by simpa) (by simpa)
  simpa [merge] using h

theorem axis_order (n p : Nat) : (ticks n p).Pairwise (· ≤ ·) := by
  unfold ticks
  rw [List.pairwise_map]
  exact List.pairwise_le_range.imp fun h => Nat.mul_le_mul_right p (by omega)

theorem ordered (x y z u v w : Nat) :
    ((visits x y z u v w).map Prod.fst).Pairwise (· ≤ ·) := by
  simp [visits, Function.comp_def, joinTicks]
  exact ordered_merge _ _ (axis_order _ _) (ordered_merge _ _
    ((axis_order _ _).filter _) ((axis_order _ _).filter _))

-- Stopping the ordered stream at its first solid cell cannot skip an
-- earlier solid event. The host supplies the occupancy predicate.
theorem first_obstacle (x y z u v w : Nat) (solid : UInt32 → Bool) (hit : Nat × Nat)
    (found : (visits x y z u v w).find? (fun e => solid e.2.toUInt32) = some hit) :
    solid hit.2.toUInt32 ∧
    ∀ e ∈ visits x y z u v w, solid e.2.toUInt32 → hit.1 ≤ e.1 := by
  obtain ⟨ok, pre, post, eq, clear⟩ := List.find?_eq_some_iff_append.mp found
  refine ⟨ok, ?_⟩
  have h := ordered x y z u v w
  rw [eq, List.map_append, List.pairwise_append] at h
  rw [eq]
  intro e he blocked
  rcases List.mem_append.mp he with mem | mem
  · have hc := clear e mem
    simp [blocked] at hc
  · rcases List.mem_cons.mp mem with rfl | mem
    · exact Nat.le_refl _
    · exact (List.pairwise_cons.mp h.2.1).1 e.1 (List.mem_map.mpr ⟨e,mem,rfl⟩)

theorem exported_crossings (x y z u v w t : Nat) :
    t ∈ (visits x y z u v w).map Prod.fst ↔ t = 0 ∨
      t ∈ ticks (delta x u) (max (delta y v) 1 * max (delta z w) 1) ∨
      t ∈ ticks (delta y v) (max (delta x u) 1 * max (delta z w) 1) ∨
      t ∈ ticks (delta z w) (max (delta x u) 1 * max (delta y v) 1) := by
  simp [visits, Function.comp_def, crossing]

end Voxel
