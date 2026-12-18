import Matching
namespace Matching

theorem cover_bound (m : List Edge) (l r : List UInt32)
    (hl : (m.map Edge.left).Nodup) (hr : (m.map Edge.right).Nodup)
    (cover : ∀ e ∈ m, e.left ∈ l ∨ e.right ∈ r) :
    m.length ≤ l.length + r.length := by
  induction m generalizing l r with
  | nil => simp
  | cons a t ih =>
    simp only [List.map_cons, List.nodup_cons] at hl hr
    simp only [List.length_cons]
    rcases cover a (by simp) with h | h
    · have bound := ih (l.erase a.left) r hl.2 hr.2 (by
        intro e he
        have ne : e.left ≠ a.left := fun eq => hl.1 (List.mem_map.mpr ⟨e,he,eq⟩)
        rw [List.mem_erase_of_ne ne]
        exact cover e (by simp [he]))
      rw [List.length_erase_of_mem h] at bound
      have := List.length_pos_of_mem h
      omega
    · have bound := ih l (r.erase a.right) hl.2 hr.2 (by
        intro e he
        have ne : e.right ≠ a.right := fun eq => hr.1 (List.mem_map.mpr ⟨e,he,eq⟩)
        rw [List.mem_erase_of_ne ne]
        exact cover e (by simp [he]))
      rw [List.length_erase_of_mem h] at bound
      have := List.length_pos_of_mem h
      omega

theorem exported_optimal (q : Request) (a : Answer) (h : solve q = .ok a) :
    valid q.graph.edges a.pairs.toList = true ∧
    ∀ m, valid q.graph.edges m = true → m.length ≤ a.pairs.size := by
  have cert : certified q.graph.edges a = true := by
    simp only [solve] at h
    split at h
    · contradiction
    · split at h
      · cases h; assumption
      · contradiction
  simp only [certified, Bool.and_eq_true, decide_eq_true_eq] at cert
  refine ⟨cert.1.1, ?_⟩
  intro m hm
  simp only [valid, Bool.and_eq_true, List.all_eq_true, List.contains_iff_mem, decide_eq_true_eq] at hm
  rw [cert.2, ← Array.length_toList, ← Array.length_toList (xs := a.right)]
  apply cover_bound m _ _ hm.1.2 hm.2
  intro e he
  have hs := List.all_eq_true.mp cert.1.2 e (hm.1.1 e he)
  simpa using hs

end Matching
