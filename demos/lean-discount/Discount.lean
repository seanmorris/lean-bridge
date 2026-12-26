namespace Discount

-- Version 1. All monetary values are integer minor units of the order currency.
structure Item where
  id : UInt32
  price : Nat
  quantity : Nat
  eligible : Bool

structure Order where
  currency : String
  items : Array Item
  discount : Nat

structure Line where
  id : UInt32
  quantity : Nat
  discount : Nat
  paid : Nat
  deriving DecidableEq

structure Allocation where
  currency : String
  lines : Array Line
  deriving DecidableEq

structure ReturnRequest where
  id : UInt32
  previous : Nat
  target : Nat

structure Refund where
  returned : Nat
  amount : Nat
  cumulative : Nat

def gross (i : Item) := i.price * i.quantity
def weight (i : Item) := if i.eligible then gross i else 0

-- A stable ascending ID order fixes ties independently of display order.
def ordered : List Item → Bool
  | a :: b :: rest => a.id < b.id && ordered (b :: rest)
  | _ => true

def inputs (o : Order) : Bool :=
  o.currency.length == 3 && o.currency.toList.all Char.isUpper &&
  0 < o.items.size && o.items.size ≤ 1024 && ordered o.items.toList &&
  o.items.all (fun i => 0 < i.quantity && i.quantity ≤ 10^12 && i.price ≤ 10^30)

-- Round the remaining coupon down, not each line's share. A difference of
-- two successive balances assigns the first spare cent to the earlier ID.
def quota (coupon total remaining : Nat) := coupon * remaining / total

def distribute (coupon total : Nat) : List Item → Nat → List Line
  | [], _ => []
  | i :: rest, balance =>
    let next := balance - weight i
    let part := quota coupon total balance - quota coupon total next
    ⟨i.id, i.quantity, part, gross i - part⟩ :: distribute coupon total rest next

def eligibleTotal (o : Order) := (o.items.toList.map weight).sum

def allocateDiscount (o : Order) : Except String Allocation :=
  let total := eligibleTotal o
  if !inputs o then .error "order.invalid"
  else if o.discount > total then .error "discount.exceeds_eligible_total"
  else .ok ⟨o.currency, (distribute o.discount total o.items.toList total).toArray⟩

-- The caller supplies the trusted order, not just an asserted total.
def validateAllocation (o : Order) (a : Allocation) : Bool :=
  match allocateDiscount o with
  | .error _ => false
  | .ok expected => decide (a = expected)

def entitlement (l : Line) (count : Nat) := l.paid * count / l.quantity

-- Requests specify a cumulative return count. Retrying an old count pays zero.
def advance (l : Line) (previous target : Nat) : Refund :=
  let count := max previous target
  let due := entitlement l count
  ⟨count, due - entitlement l previous, due⟩

-- An optional immutable checkout saves revalidating the same allocation for
-- every line in a batch. It never stores the count of units already returned.
structure Checkout where
  allocation : Allocation

def prepare (o : Order) (a : Allocation) : Except String Checkout :=
  if validateAllocation o a then .ok ⟨a⟩ else .error "allocation.mismatch"

def refundPrepared (c : Checkout) (r : ReturnRequest) : Except String Refund :=
  match c.allocation.lines.toList.find? (fun l => l.id == r.id) with
  | none => .error "return.unknown_item"
  | some l =>
    if r.previous > l.quantity || r.target > l.quantity then .error "return.exceeds_quantity"
    else .ok (advance l r.previous r.target)

def calculateRefund (o : Order) (a : Allocation) (r : ReturnRequest) : Except String Refund := do
  let c ← prepare o a
  refundPrepared c r

end Discount
