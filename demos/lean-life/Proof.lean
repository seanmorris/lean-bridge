import Life

namespace Life

theorem birth (n : Nat) : rule 0 n = 1 ↔ n = 3 := by
  simp [rule]

theorem survival (n : Nat) : rule 1 n = 1 ↔ n = 2 ∨ n = 3 := by
  simp [rule]
  omega

theorem outside (b : ByteArray) (w h : Nat) (x y : Int)
    (edge : x < 0 ∨ y < 0 ∨ x ≥ w ∨ y ≥ h) : cell b w h x y = 0 := by
  simp [cell, edge]

theorem block_stable :
    let block : ByteArray := ⟨#[1,1,1,1]⟩
    generation block 2 2 = block := by decide +kernel

theorem blinker_cycles :
    let row : ByteArray := ⟨#[0,0,0, 1,1,1, 0,0,0]⟩
    let col : ByteArray := ⟨#[0,1,0, 0,1,0, 0,1,0]⟩
    generation row 3 3 = col ∧ generation col 3 3 = row := by decide +kernel

theorem exported_step (w h : UInt16) (b : ByteArray) (hw : w ≠ 0) (hh : h ≠ 0)
    (size : b.size = w.toNat * h.toNat) (binary : b.data.all (· ≤ 1)) :
    let next := generation b w.toNat h.toNat
    step w h b = pure next ∧ next.size = w.toNat * h.toNat ∧
    ∀ i (hi : i < b.size),
      let n := neighbors b w.toNat h.toNat (i % w.toNat : Nat) (i / w.toNat : Nat)
      next[i]? = some (if n = 3 ∨ (b[i].toNat = 1 ∧ n = 2) then 1 else 0) := by
  have len : (generation b w.toNat h.toNat).size = b.size := by
    rw [← ByteArray.size_data]
    simp [generation]
  refine ⟨?_, len.trans size, ?_⟩
  · unfold step
    rw [if_neg (by simp [hw, hh, size]), if_pos binary]
  intro i hi
  rw [getElem?_pos _ _ (len.symm ▸ hi), ByteArray.getElem_eq_getElem_data]
  simp [generation, rule]

end Life
