namespace Parties

/-- A group needs at least one seat. -/
abbrev Group := { size : UInt32 // 0 < size }

/-- Reject an empty group before assigning seats. -/
def check (size : UInt32) : Option Group :=
  if h : 0 < size then some ⟨size, h⟩ else none

/-- Leave one seat for the group leader. -/
def guests (groupSize : Group) : UInt32 := groupSize.val - 1

/-- Count guests for each group, keeping the original rows. -/
def rows (bookings : Array (Array Group)) : Array (Array UInt32) :=
  bookings.map fun row => row.map guests

end Parties
