import Policy

namespace Policy

inductive Reachable (g : Graph) : UInt32 → Prop where
  | direct {r} : r < g.count → r ∈ g.assigned.toList → Reachable g r
  | inheritRole {e} : e ∈ g.links.toList → Reachable g e.child →
      e.parent < g.count → Reachable g e.parent

theorem ids_exact (g : Graph) (r : UInt32) : r ∈ ids g ↔ r < g.count := by
  simp only [ids, List.mem_map, List.mem_range]
  constructor
  · rintro ⟨i, hi, rfl⟩
    rw [UInt32.lt_iff_toNat_lt, UInt32.toNat_ofNat', Nat.mod_eq_of_lt (Nat.lt_trans hi g.count.toNat_lt)]
    exact hi
  · intro hr
    exact ⟨r.toNat, UInt32.lt_iff_toNat_lt.mp hr, UInt32.ofNat_toNat⟩

theorem ids_sorted (g : Graph) : (ids g).Pairwise (· < ·) := by
  apply List.pairwise_map.mpr
  apply List.pairwise_lt_range.imp_of_mem
  intro a b ha hb h
  have bound := Nat.lt_trans (List.mem_range.mp hb) g.count.toNat_lt
  simpa only [UInt32.lt_iff_toNat_lt, UInt32.toNat_ofNat', Nat.mod_eq_of_lt bound,
    Nat.mod_eq_of_lt (Nat.lt_trans h bound)] using h

theorem enabled_iff (g : Graph) (seen : List UInt32) (r : UInt32) :
    enabled g seen r = true ↔ r ∈ g.assigned.toList ∨
      ∃ e ∈ g.links.toList, e.parent = r ∧ e.child ∈ seen := by
  simp only [enabled, Bool.or_eq_true, List.contains_iff_mem, List.any_eq_true,
    Bool.and_eq_true, beq_iff_eq]

private theorem closed_exact (g : Graph) (pending seen : List UInt32)
    (known : ∀ r ∈ seen, Reachable g r)
    (cover : ∀ r, r < g.count → r ∈ pending ∨ r ∈ seen)
    (closed : ∀ r ∈ pending, ¬ enabled g seen r = true) :
    ∀ r, r ∈ seen ↔ Reachable g r := by
  have add : ∀ r, r < g.count → enabled g seen r = true → r ∈ seen := by
    intro r hr h
    exact (cover r hr).resolve_left fun hp => closed r hp h
  intro r
  refine ⟨known r, ?_⟩
  intro h
  induction h with
  | direct hr ha => exact add _ hr ((enabled_iff ..).mpr (.inl ha))
  | inheritRole he _ hr ih => exact add _ hr ((enabled_iff ..).mpr (.inr ⟨_, he, rfl, ih⟩))

private theorem visit_exact (g : Graph) (fuel : Nat) (pending seen : List UInt32)
    (len : pending.length = fuel) (bounds : ∀ r ∈ pending, r < g.count)
    (known : ∀ r ∈ seen, Reachable g r)
    (cover : ∀ r, r < g.count → r ∈ pending ∨ r ∈ seen) :
    ∀ r, r ∈ visit g fuel pending seen ↔ Reachable g r := by
  induction fuel generalizing pending seen with
  | zero =>
    simp only [visit]
    apply closed_exact g pending seen known cover
    simp [List.length_eq_zero_iff.mp len]
  | succ n ih =>
    simp only [visit]
    split
    · rename_i h
      exact closed_exact g pending seen known cover (List.find?_eq_none.mp h)
    · rename_i r h
      have mem := List.mem_of_find?_eq_some h
      have hr := bounds r mem
      have reach : Reachable g r := by
        rcases (enabled_iff ..).mp (List.find?_some h) with ha | ⟨e, he, eq, hc⟩
        · exact .direct hr ha
        · subst r
          exact .inheritRole he (known _ hc) hr
      apply ih
      · rw [List.length_erase_of_mem mem, len]
        rfl
      · exact fun a ha => bounds a (List.mem_of_mem_erase ha)
      · intro a ha
        rcases List.mem_cons.mp ha with rfl | ha
        · exact reach
        · exact known a ha
      · intro a ha
        by_cases eq : a = r
        · exact .inr (List.mem_cons.mpr (.inl eq))
        exact (cover a ha).imp (List.mem_erase_of_ne eq).mpr (List.mem_cons_of_mem r)

theorem effective_exact (g : Graph) (r : UInt32) : r ∈ effective g ↔ Reachable g r := by
  have seen := visit_exact g (ids g).length (ids g) [] rfl
    (fun a => (ids_exact g a).mp) (by simp) (fun a h => .inl ((ids_exact g a).mpr h)) r
  simp only [effective, List.mem_filter, List.contains_iff_mem, seen, ids_exact]
  exact ⟨And.right, fun h => ⟨by cases h <;> assumption, h⟩⟩

def Witness (p : Model) (a : UInt32) (grant : Bool) (r : UInt32) : Prop :=
  Reachable p.graph r ∧ ∃ rule ∈ p.rules.toList,
    rule.role = r ∧ rule.action = a ∧ rule.grant = grant

def Has (p : Model) (a : UInt32) (grant : Bool) := ∃ r, Witness p a grant r

private theorem matching_exact (p : Model) (a r : UInt32) (grant : Bool) :
    r ∈ matching ⟨effective p.graph, p.rules⟩ a grant ↔ Witness p a grant r := by
  simp only [matching, List.mem_filter, effective_exact, List.any_eq_true, Bool.and_eq_true,
    beq_iff_eq, Witness, and_assoc]

theorem prepared_equivalent {p : Model} {s : Prepared} (h : prepare p = .ok s) (a : UInt32) :
    evaluate p a = .ok (query s a) := by
  unfold evaluate
  rw [h]
  rfl

theorem invalid_rejected {p : Model} (h : valid p = false) (a : UInt32) :
    evaluate p a = .error "policy.invalid" := by
  unfold evaluate prepare
  rw [if_neg (by simp [h])]
  rfl

theorem evaluate_exact (p : Model) (a : UInt32) (d : Decision) :
    evaluate p a = .ok d ↔ valid p = true ∧ d = query ⟨effective p.graph, p.rules⟩ a := by
  cases h : valid p
  · simp [invalid_rejected h]
  · rw [prepared_equivalent (p := p) (s := ⟨effective p.graph, p.rules⟩) (by simp [prepare, h])]
    simp [eq_comm]

theorem explanation_exact {p : Model} {a : UInt32} {d : Decision}
    (ok : evaluate p a = .ok d) (r : UInt32) :
    (r ∈ d.effective ↔ Reachable p.graph r) ∧
    (r ∈ d.grants ↔ Witness p a true r) ∧ (r ∈ d.vetoes ↔ Witness p a false r) := by
  rw [((evaluate_exact ..).mp ok).2]
  exact ⟨effective_exact .., matching_exact .., matching_exact ..⟩

theorem explanation_sorted {p : Model} {a : UInt32} {d : Decision}
    (ok : evaluate p a = .ok d) :
    d.effective.Pairwise (· < ·) ∧ d.grants.Pairwise (· < ·) ∧ d.vetoes.Pairwise (· < ·) := by
  rw [((evaluate_exact ..).mp ok).2]
  have sorted : (effective p.graph).Pairwise (· < ·) := (ids_sorted _).filter _
  exact ⟨sorted, sorted.filter _, sorted.filter _⟩

private theorem empty_iff (p : Model) (a : UInt32) (grant : Bool) :
    (matching ⟨effective p.graph, p.rules⟩ a grant).isEmpty = true ↔ ¬ Has p a grant := by
  simp only [List.isEmpty_iff, List.eq_nil_iff_forall_not_mem, matching_exact, Has, not_exists]

theorem verdict_exact {p : Model} {a : UInt32} {d : Decision}
    (ok : evaluate p a = .ok d) :
    (d.verdict = .allowed ↔ Has p a true ∧ ¬ Has p a false) ∧
    (d.verdict = .vetoed ↔ Has p a false) ∧
    (d.verdict = .noGrant ↔ ¬ Has p a true ∧ ¬ Has p a false) := by
  have exists_iff (b : Bool) : Has p a b ↔
      ¬ (matching ⟨effective p.graph, p.rules⟩ a b).isEmpty = true := by
    rw [empty_iff]
    exact Classical.not_not.symm
  rw [((evaluate_exact ..).mp ok).2, exists_iff true, exists_iff false]
  simp only [query]
  cases (matching ⟨effective p.graph, p.rules⟩ a true).isEmpty <;>
    cases (matching ⟨effective p.graph, p.rules⟩ a false).isEmpty <;> simp

theorem grant_preserves_access {p : Model} {a : UInt32} {d d' : Decision}
    (ok : evaluate p a = .ok d) (r b : UInt32)
    (added : evaluate {p with rules := p.rules.push ⟨r, b, true⟩} a = .ok d')
    (allowed : d.verdict = .allowed) : d'.verdict = .allowed := by
  obtain ⟨⟨i, reach, rule, mem, h⟩, noDeny⟩ := (verdict_exact ok).1.mp allowed
  apply (verdict_exact added).1.mpr
  constructor
  · exact ⟨i, reach, rule, by simp [mem], h⟩
  · rintro ⟨j, reach', rule', mem', h'⟩
    simp only [Array.toList_push, List.mem_append, List.mem_singleton] at mem'
    rcases mem' with m | rfl
    · exact noDeny ⟨j, reach', rule', m, h'⟩
    · cases h'.2.2

theorem deny_preserves_refusal {p : Model} {a : UInt32} {d d' : Decision}
    (ok : evaluate p a = .ok d) (r b : UInt32)
    (added : evaluate {p with rules := p.rules.push ⟨r, b, false⟩} a = .ok d')
    (denied : d.verdict ≠ .allowed) : d'.verdict ≠ .allowed := by
  intro now
  obtain ⟨⟨i, reach, rule, mem, h⟩, noDeny⟩ := (verdict_exact added).1.mp now
  apply denied
  apply (verdict_exact ok).1.mpr
  constructor
  · simp only [Array.toList_push, List.mem_append, List.mem_singleton] at mem
    rcases mem with m | rfl
    · exact ⟨i, reach, rule, m, h⟩
    · cases h.2.2
  · rintro ⟨j, reach', rule', mem', h'⟩
    exact noDeny ⟨j, reach', rule', by simp [mem'], h'⟩

end Policy
