namespace DependentFin

/-- Count backward from the last index. With eight positions, index 2 maps to 5. -/
def mirror (bound : Nat) (value : Fin bound) : Nat :=
  bound - 1 - value.val

end DependentFin
