import Backoff
namespace Backoff

theorem bounded (b c i : Nat) : ceiling b c i ≤ c := Nat.min_le_left _ _

theorem grows (b c i : Nat) : ceiling b c i ≤ ceiling b c (i+1) := by
  unfold ceiling
  rw [Nat.pow_succ, ← Nat.mul_assoc]
  omega

theorem saturated (b c i : Nat) (h : c ≤ b * 2^i) : ceiling b c i = c :=
  Nat.min_eq_left h

theorem jitter (s : UInt32) (n : Nat) (h : 0 < n) :
    1 ≤ sample s n ∧ sample s n ≤ n := by
  unfold sample
  exact ⟨Nat.succ_pos _, Nat.mod_lt _ h⟩

theorem exported_delay (b c : UInt32) (i : UInt8) (s : UInt32)
    (hb : b ≠ 0) (hc : c ≠ 0) :
    delay b c i s = pure (sample s (ceiling b.toNat c.toNat i.toNat)).toUInt32 := by
  simp [delay, hb, hc]

end Backoff
