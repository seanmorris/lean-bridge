namespace Bounds

/-- Turn a seat index that starts at zero into the number printed on the seat. -/
def seat (seats : Nat) (index : Fin seats) : Nat := index.val + 1

/-- Number the days of a week from 1 to 7, starting with Monday. -/
def day (weekday : Fin 7) : Nat := weekday.val + 1

/-- Find the seat number on a ticket when a row starts at a specified number. -/
def ticket (start : Nat) (seats : Nat) (offset : Fin seats) : Nat :=
  start + offset.val

end Bounds
