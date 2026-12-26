namespace Policy

structure Link where
  child : UInt32
  parent : UInt32

structure Graph where
  count : UInt32
  assigned : Array UInt32
  links : Array Link

structure Rule where
  role : UInt32
  action : UInt32
  grant : Bool

structure Model where
  graph : Graph
  rules : Array Rule

structure Prepared where
  roles : List UInt32
  rules : Array Rule

inductive Verdict where
  | allowed
  | vetoed
  | noGrant
  deriving DecidableEq

structure Decision where
  verdict : Verdict
  effective : List UInt32
  grants : List UInt32
  vetoes : List UInt32

def valid (p : Model) : Bool :=
  let g := p.graph
  g.count ≤ 32 && g.assigned.size ≤ 64 && g.links.size ≤ 128 && p.rules.size ≤ 256 &&
    g.assigned.all (· < g.count) &&
    g.links.all (fun e => e.child < g.count && e.parent < g.count) &&
    p.rules.all (·.role < g.count)

def ids (g : Graph) := (List.range g.count.toNat).map UInt32.ofNat

def enabled (g : Graph) (seen : List UInt32) (r : UInt32) : Bool :=
  g.assigned.toList.contains r ||
    g.links.toList.any (fun e => e.parent == r && seen.contains e.child)

-- Each step removes a role from pending. A cycle cannot add the same role twice.
def visit (g : Graph) : Nat → List UInt32 → List UInt32 → List UInt32
  | 0, _, seen => seen
  | n + 1, pending, seen =>
    match pending.find? (enabled g seen) with
    | none => seen
    | some r => visit g n (pending.erase r) (r :: seen)

def effective (g : Graph) : List UInt32 :=
  let roles := ids g
  let seen := visit g roles.length roles []
  roles.filter seen.contains

def matching (p : Prepared) (action : UInt32) (grant : Bool) :=
  p.roles.filter fun r => p.rules.toList.any fun rule =>
    rule.role == r && rule.action == action && rule.grant == grant

/-- Check another action without traversing the same inheritance graph again. -/
def query (p : Prepared) (action : UInt32) : Decision :=
  let grants := matching p action true
  let vetoes := matching p action false
  let verdict := if !vetoes.isEmpty then Verdict.vetoed
    else if grants.isEmpty then Verdict.noGrant else Verdict.allowed
  ⟨verdict, p.roles, grants, vetoes⟩

/-- Snapshot the rules and all roles inherited by this subject. -/
def prepare (p : Model) : Except String Prepared :=
  if valid p then .ok ⟨effective p.graph, p.rules⟩ else .error "policy.invalid"

/-- Decide one action. Role IDs are in [0, count); action IDs are open-ended. -/
def evaluate (p : Model) (action : UInt32) : Except String Decision := do
  return query (← prepare p) action

end Policy
