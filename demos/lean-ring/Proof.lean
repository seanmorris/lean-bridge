import Ring
namespace Ring

variable {α : Type} [Inhabited α]

omit [Inhabited α] in
theorem capacity (b : Buffer α) (x : α) :
    (insert b x).size = min b.slots.size (b.size + 1) ∧
    (insert b x).slots.size = b.slots.size := by simp [insert]

theorem newest (b : Buffer α) (x : α) (h : 0 < b.slots.size) :
    atAge (insert b x) 0 = x := by
  simp [atAge, insert, Array.getElem?_setIfInBounds_self_of_lt (Nat.mod_lt _ h)]

theorem previous (b : Buffer α) (x : α) (i : Nat) (hi : i + 1 < b.slots.size) :
    atAge (insert b x) (i + 1) = atAge b i := by
  let n := b.slots.size
  let j := (b.head + n - 1) % n
  have hn : 0 < n := by unfold n; omega
  have hj : j < n := Nat.mod_lt _ hn
  have eq : (j + (i+1)) % n = (b.head + i) % n := by
    unfold j
    rw [Nat.mod_add_mod, show b.head + n - 1 + (i+1) = b.head + i + n by omega, Nat.add_mod_right]
  have ne : j ≠ (j + (i+1)) % n := by
    change i + 1 < n at hi
    by_cases h : j + (i+1) < n
    · rw [Nat.mod_eq_of_lt h]; omega
    · rw [Nat.mod_eq_sub_mod (by omega), Nat.mod_eq_of_lt (by omega)]; omega
  simp only [atAge, insert, Array.size_setIfInBounds]
  rw [Array.getElem?_setIfInBounds_ne ne, eq]

theorem resized (b : Buffer α) (s n i : Nat) (h : i < min n (b.size - s)) :
    atAge (trim b s n) i = atAge b (s + i) := by
  have hi : i < n := by omega
  simp [atAge, trim, Nat.mod_eq_of_lt hi, hi]

theorem exported_push (s : History) (x : String) (h : 0 < s.buf.slots.size) :
    atAge (push s x).state.buf 0 = x := by
  exact newest s.buf x h

end Ring
