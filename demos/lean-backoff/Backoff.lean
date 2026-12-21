namespace Backoff

def ceiling (base cap : Nat) (attempt : Nat) := min cap (base * 2 ^ attempt)

def ceilingMs (base cap : UInt32) (attempt : UInt8) : UInt32 :=
  (ceiling base.toNat cap.toNat attempt.toNat).toUInt32

def sample (seed : UInt32) (limit : Nat) : Nat :=
  let x := seed ^^^ (seed <<< 13)
  let y := x ^^^ (x >>> 17)
  (y ^^^ (y <<< 5)).toNat % limit + 1

def delay (base cap : UInt32) (attempt : UInt8) (seed : UInt32) : EIO String UInt32 := do
  if base == 0 || cap == 0 then throw "Positive base and cap required"
  return (sample seed (ceiling base.toNat cap.toNat attempt.toNat)).toUInt32

end Backoff
