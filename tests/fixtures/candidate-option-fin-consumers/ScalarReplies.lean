namespace FinReplies

-- The host supplies every observed value. No value is used to index a collection.
private def digit (x : Option (Fin 5)) : Nat :=
  match x with | none => 7 | some d => 10 * (d.val + 1)

def maybe (host : Nat → Option (Fin 5)) : Nat :=
  (List.range 4).foldl (fun acc n => acc + digit (host n)) 0

def none0 (host : Nat → Option (Fin 0)) : Nat :=
  match host 1 with | none => 11 | some _ => 12

def wide (host : Nat → Option (Fin 184467440737095516170)) : Nat :=
  match host 1 with | none => 0 | some d => d.val + 1

def twice (first : Nat → Option (Fin 5)) (second : Nat → Nat) : Nat :=
  let a := digit (first 1)
  a + second a

end FinReplies
