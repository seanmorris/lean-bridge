namespace Matching

structure Edge where
  left : UInt32
  right : UInt32
  deriving DecidableEq, Inhabited

structure Graph where
  edges : List Edge
  vertices : List UInt32

structure Request where
  graph : Graph
  initial : Array Edge

-- A caller supplies the original graph and a witness, never a search trace.
structure Proposal where
  graph : Graph
  pairs : Array Edge
  left : Array UInt32
  right : Array UInt32

structure Answer where
  pairs : Array Edge
  left : Array UInt32
  right : Array UInt32
  steps : Array (Array Edge)

def graph (edges : Array Edge) : Graph := ⟨edges.toList, (edges.toList.map Edge.left).eraseDups⟩

def valid (es m : List Edge) : Bool :=
  m.all (fun e => es.contains e) && decide (m.map Edge.left).Nodup &&
    decide (m.map Edge.right).Nodup

def nbr (es : List Edge) (us : List UInt32) :=
  ((es.filter fun e => us.contains e.left).map Edge.right).eraseDups

-- Breadth-first alternating layers, stopping at the first free right vertex.
def bfs (es m : List Edge) : List (List UInt32) := Id.run do
  let roots := (es.map Edge.left).eraseDups.filter fun x => !(m.map Edge.left).contains x
  let mut seen := roots
  let mut front := roots
  let mut levels := [roots]
  for _ in [:es.length] do
    let vs := nbr es front
    if vs.any (fun v => !(m.map Edge.right).contains v) then break
    front := m.filterMap fun e =>
      if vs.contains e.right && !seen.contains e.left then some e.left else none
    if front.isEmpty then break
    seen := front ++ seen
    levels := front :: levels
  return levels.reverse

def path (es m : List Edge) (x : UInt32) (levels : List (List UInt32)) : Option (List Edge) :=
  let search := levels.foldr (fun level (next : Option (UInt32 → Option (List Edge))) =>
    some fun u => if !level.contains u then none else es.findSome? fun e =>
      if e.left != u then none else
      match m.find? (fun y => y.right == e.right), next with
      | none, none => some [e]
      | some y, some f => (f y.left).map (e :: ·)
      | _, _ => none) none
  search.bind (· x)

def rounds (es initial : List Edge) : List Edge × Array (Array Edge) := Id.run do
  let mut m := initial
  let mut trace := #[]
  for _ in [:es.length] do
    let levels := bfs es m
    let (result,steps,_) := (levels.headD []).foldl (fun (current,log,unused) x =>
      match path unused m x levels with
      | none => (current,log,unused)
      | some p =>
        let free := fun e : Edge => !(p.map Edge.left).contains e.left
        let changed := p ++ current.filter free
        (changed,log.push changed.toArray,unused.filter fun e =>
          free e && !(p.map Edge.right).contains e.right)) (m,trace,es)
    if result.length ≤ m.length then break
    m := result
    trace := steps
  return (m,trace)

def covers (p : Proposal) : Bool :=
  p.graph.edges.all (fun e => p.left.contains e.left || p.right.contains e.right)

-- The same check guards both external answers and our own solver.
def check (p : Proposal) : Except String (Array Edge) :=
  if !valid p.graph.edges p.pairs.toList then
    if p.pairs.any (fun e => !p.graph.edges.contains e) then
      .error "A proposed pair is not an edge of this graph."
    else .error "Two pairs use the same endpoint."
  else if !covers p then .error "The cover misses an edge."
  else if p.pairs.size != p.left.size + p.right.size then
    .error "The pair count and the cover size differ."
  else .ok p.pairs

def solve (r : Request) : Except String Answer :=
  let es := r.graph.edges
  if !valid es r.initial.toList then .error "Incompatible or repeated endpoints" else
  let (m,steps) := rounds es r.initial.toList
  let seen := (bfs es m).flatten
  let cover := r.graph.vertices.filter fun x => !seen.contains x
  let a : Answer := ⟨m.toArray, cover.toArray, (nbr es seen).toArray, steps⟩
  match check ⟨r.graph, a.pairs, a.left, a.right⟩ with
  | .ok _ => .ok a
  | .error reason => .error reason

end Matching
