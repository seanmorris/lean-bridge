namespace Parties

/-- Add a seat for the guide. Reject empty groups and totals too large for UInt32. -/
def withGuide (visitors : UInt32) : Option Group :=
  if visitors == 0 then none else check (visitors + 1)

/-- Count everyone in the group, including the guide. -/
def total (guests : Group) : UInt32 := guests.val

end Parties
