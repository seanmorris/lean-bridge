namespace Capacity

/-- Reserve as many seats as the group needs, up to the number still available. -/
def reserve (groupSize seatsLeft : UInt32) : UInt32 :=
  if groupSize ≤ seatsLeft then groupSize else seatsLeft

def WithinCapacity (book : UInt32 → UInt32 → UInt32) : Prop :=
  ∀ groupSize seatsLeft, book groupSize seatsLeft ≤ seatsLeft

theorem fits : WithinCapacity reserve := by
  intro groupSize seatsLeft
  unfold reserve
  split
  · assumption
  · exact UInt32.le_refl _

/-- Read the number of seats in an empty van. -/
def emptyVan : UInt32 := 8

end Capacity
