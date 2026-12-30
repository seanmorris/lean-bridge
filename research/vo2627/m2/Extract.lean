import Lean
import Cases

open Lean Meta

namespace Diagnostic
set_option maxHeartbeats 8000000
set_option maxRecDepth 2048

-- Only modules compiled from the pinned source archive and the pinned Lean
-- distribution are members of this experimental package environment.
private def origin (n : Name) : MetaM Json := do
  let env ← getEnv
  let some idx := env.getModuleIdxFor? n | throwError "unregistered origin {n}"
  let mod := env.header.moduleNames[idx.toNat]!
  let pkg ← match mod with
    | `Corpus => pure "vo2662-probe"
    | `Cases => pure "vo2627-controls"
    | `Portable => pure "lean-bridge-dictionaries"
    | _ => if mod.getRoot == `Init || mod.getRoot == `Std then pure "lean-4.37.1"
           else throwError "unapproved module {mod} for {n}"
  return Json.mkObj [("package", toJson pkg), ("module", toJson mod), ("declaration", toJson n)]

private def aliases := #[``Probe.A, ``Probe.B, ``Probe.NatChain, ``Probe.TextChain,
  ``Probe.TreeBox, ``Probe.TreeTag, ``Probe.TreeEntries, ``Probe.LeftNat, ``Probe.RightNat,
  ``Probe.NatChild, ``Probe.NatParent, ``Probe.Ambiguous, ``Probe.CheckedNat, ``Probe.Hidden]

private def closed (e : Expr) : MetaM Unit := do
  if e.hasFVar || e.hasMVar || e.hasLooseBVars || e.hasLevelParam || e.hasLevelMVar then
    throwError "open term or unresolved universe"

private def expand (input : Expr) : MetaM (Expr × Option Name) := do
  let t := input.consumeMData
  closed t
  let some n := t.constName? | return (t, none)
  if !aliases.contains n then return (t, none)
  let .defnInfo d ← getConstInfo n | throwError "invalid alias {n}"
  let .abbrev := d.hints | throwError "not an abbrev {n}"
  unless d.safety == .safe && d.levelParams.isEmpty && (← isDefEq d.value t) do
    throwError "unsafe or polymorphic alias {n}"
  let _ ← origin n
  closed d.value
  return (d.value.consumeMData, some n)

private def builtin := [``Option, ``Array, ``Prod, ``String, ``Bool, ``Nat, ``Fin]

private def levelValues (levels : List Level) : MetaM (Array Nat) := do
  let mut vs := #[]
  for l in levels do
    let some n := l.toNat | throwError "unresolved universe"
    vs := vs.push n
  return vs

private def tuple (source : Json) (levels : Array Nat) (args : Array Json) : Json :=
  Json.mkObj [("version", toJson 1), ("origin", source), ("universes", toJson levels),
    ("arity", toJson args.size), ("arguments", .arr args)]

-- Preserve the entire approved instance expression including its dictionaries.
private partial def instanceTerm (t : Expr) (fuel : Nat) : MetaM Json := do
  if fuel == 0 then throwError "instance nesting bound"
  let .const n ls := t.getAppFn | throwError "nonconstant instance"
  return tuple (← origin n) (← levelValues ls) (← t.getAppArgs.mapM (instanceTerm · (fuel-1)))

private structure Shape where
  term : Expr
  head : Name
  levels : List Level
  key : Json
  alias : Option Name
  children : Array (Nat × Expr)

private partial def describe (input : Expr) (path : String) (depth : Nat := 0) : MetaM Shape := do
  if depth > 24 then throwError "{path} - application nesting bound"
  let (t, alias) ← try expand input catch ex => throwError "{path} - {ex.toMessageData}"
  if let .forallE _ domain body _ := t then
    if body.hasLooseBVars then throwError "{path} - dependent callback"
    let args ← #[domain, body].mapM fun a => do
      return Json.mkObj [("kind", toJson "type"), ("key", (← describe a path (depth+1)).key)]
    let source := Json.mkObj [("package",toJson "lean-4.37.1"),("module",toJson "kernel"),("declaration",toJson "arrow")]
    return ⟨t, `arrow, [], tuple source #[] args, alias, #[(0,domain),(1,body)]⟩
  let .const head levels := t.getAppFn | throwError "{path} - expected a closed constant application"
  let .inductInfo info ← getConstInfo head | throwError "{path} - unapproved head or alias {head}"
  let source ← origin head
  if info.isUnsafe || info.numIndices != 0 then throwError "{path} - unsupported indexed or unsafe family {head}"
  let args := t.getAppArgs
  if info.numParams != args.size || args.size > 16 || levels.length != info.levelParams.length then
    throwError "{path} - arity mismatch for {head}"
  let vs ← levelValues levels
  if vs.any (· != 0) then throwError "{path} - unsupported universe"
  check t
  unless ← isType t do throwError "{path} - expected type"
  let mut signature ← inferType (mkConst head levels)
  let mut ordered := #[]
  let mut children := #[]
  for i in [:args.size] do
    let arg := args[i]!.consumeMData
    let here := s!"{path}.arguments[{i}]"
    let .forallE _ dom body bi := signature | throwError "{here} - missing parameter"
    unless ← isDefEq (← inferType arg) dom do throwError "{here} - parameter type"
    if bi == .instImplicit then
      let allowed := (← getConstInfo ``Cases.standard).type.bindingDomain!.getAppArgs[1]!
      unless head == ``Cases.EqBox && i == 1 && args[0]! == mkConst ``String && arg == allowed do
        throwError "{here} - unauthorized instance"
      ordered := ordered.push <| Json.mkObj [("kind",toJson "instance"),("term",← instanceTerm arg 12)]
    else if dom.isSort then
      let child ← describe arg here (depth+1)
      ordered := ordered.push <| Json.mkObj [("kind",toJson "type"),("key", child.key)]
      children := children.push (i,arg)
    else if dom == mkConst ``Nat && [``Cases.Width, ``Fin, ``Cases.WithProof].contains head && i == 0 then
      let some v := arg.nat? | throwError "{here} - expected a natural literal"
      unless arg == mkNatLit v && v <= 65535 do throwError "{here} - noncanonical natural argument"
      ordered := ordered.push <| Json.mkObj [("kind",toJson "nat"),("value",toJson (toString v))]
    else throwError "{here} - unsupported value, instance or proof"
    signature := body.instantiate1 arg
  return ⟨t, head, levels, tuple source vs ordered, alias, children⟩

private structure Member where
  kind : String
  label : String
  target : Expr
  projection : Option Name := none
  parent : Option Name := none

private def members (s : Shape) (path : String) : MetaM (Array Member × Array Json × Array Name) := do
  let mut edges := s.children.map fun (i,t) => Member.mk "provenance" s!"arguments[{i}]" t none none
  if builtin.contains s.head || s.head == `arrow then
    if [``Prod, ``Option, ``Array].contains s.head then
      for (i,t) in s.children do
        edges := edges.push {kind := "storage", label := s!"payload[{i}]", target := t}
    return (edges, #[], #[])
  let ic ← getConstInfoInduct s.head
  let env ← getEnv
  let fields := if isStructure env s.head then getStructureFields env s.head else #[]
  let mut erased := #[]
  let args := s.term.getAppArgs
  for ctor in ic.ctors do
    let ci ← getConstInfoCtor ctor
    unless ci.induct == s.head && ci.numParams == args.size do
      throwError "{path}.{ctor} - constructor origin"
    let applied := mkAppN (mkConst ctor s.levels) args
    let (ms, proofs) ← forallTelescope (← inferType applied) fun xs result => do
      unless (← isDefEq result s.term) && xs.size == ci.numFields do
        throwError "{path}.{ctor} - constructor signature"
      let obj := mkAppN applied xs
      let mut ms := #[]
      let mut proofs := #[]
      for i in [:xs.size] do
        let x := xs[i]!
        let field := (← x.fvarId!.getDecl).userName
        let ty ← inferType x
        let label := s!"{ctor}.{field}"
        let mut projection := none
        let mut parent := none
        if isStructure env s.head then
          unless fields[i]? == some field do throwError "{path}.{label} - field order"
          let some p := getProjFnForField? env s.head field | throwError "{path}.{label} - missing projection"
          let some pi := env.getProjectionFnInfo? p | throwError "{path}.{label} - projection metadata"
          let term := mkApp (mkAppN (mkConst p s.levels) args) obj
          check term
          unless pi.i == i && pi.ctorName == ctor && pi.numParams == args.size &&
              (← isDefEq (← inferType term) ty) && (← isDefEq term x) do
            throwError "{path}.{label} - projection signature"
          projection := some p
          parent := isSubobjectField? env s.head field
          if let some n := parent then
            unless ty.getAppFn.constName? == some n do throwError "{path}.{label} - parent identity"
        if ← isProp ty then
          unless s.head == ``Probe.Checked && i == 2 && field == `positive &&
              (← isDefEq ty (← mkLT (mkNatLit 0) xs[1]!)) do throwError "{path}.{label} - unsupported proof"
          proofs := proofs.push <| Json.mkObj [("field",toJson field),("position",toJson i),
            ("projection",toJson projection),("predicate",toJson "0 < count")]
        else
          if ty.hasFVar then throwError "{path}.{label} - dependent storage"
          ms := ms.push <| Member.mk (if parent.isSome then "parent" else "storage") label ty projection parent
      return (ms,proofs)
    edges := edges ++ ms
    erased := erased ++ proofs
  return (edges,erased,ic.ctors.toArray)
-- A node is reserved by its full tuple before its constructor fields enter
-- the queue. Local ordinals below are references in this one observation.
private structure Pending where
  shape : Shape
  path : String
  ancestors : Array (Name × Json)

-- Permit structural descent through an already present argument, such as
-- Box (Box Nat). A smaller printed name alone proves no such descent.
private def subkey (candidate outer : Json) (fuel : Nat) : Bool :=
  match fuel with
  | 0 => false
  | n+1 =>
    match outer.getObjVal? "arguments" with
    | .ok (.arr args) => args.any fun a =>
      match a.getObjVal? "key" with
      | .ok k => k == candidate || subkey candidate k n
      | _ => false
    | _ => false

private def reserve (nodes : Array Pending) (item : Pending) : MetaM (Array Pending × Nat) := do
  let t := item.shape
  if let some i := nodes.findIdx? (fun n => n.shape.key == t.key) then
    return (nodes, i)
  if nodes.size >= 128 then throwError "{item.path} - node budget"
  if t.key.compress.utf8ByteSize > 65536 then throwError "{item.path} - key budget"
  if !builtin.contains t.head then
    for (name,key) in item.ancestors do
      if name == t.head && key != t.key && !subkey t.key key 24 then
        throwError "{item.path} - unproved parameter change {name}"
  return (nodes.push item, nodes.size)

private def flags (s : Shape) (proofs : Array Json) : Array String :=
  if !proofs.isEmpty then #["checked"]
  else if s.head == ``Fin then #["refinement"]
  else if s.head == ``Cases.Resource then #["resource"]
  else if s.head == `arrow then #["callback"]
  else #[]

private def parentChoices (target : Shape) : MetaM (Array Name) := do
  let mut names := #[]
  for n in aliases do
    let candidate ← describe (mkConst n) s!"aliases.{n}"
    if candidate.key == target.key then names := names.push n
  return names

-- Equal type tuples can occur with different spellings within one export.
-- Preserve those names before interning, including nested type arguments.
private def spellings (s : Shape) (path : String) (fuel : Nat) : MetaM (Array Json) := do
  match fuel with
  | 0 => throwError "{path} - spelling budget"
  | k+1 =>
    let mut result := #[]
    for (i,term) in s.children do
      let site := s!"{path}.arguments[{i}]"
      let child ← describe term site
      if let some name := child.alias then
        result := result.push <| Json.mkObj [("site",toJson site),("alias",toJson name),("key",child.key)]
      result := result ++ (← spellings child site k)
    return result

private def walk (decl : Name) (roots : Array (String × Expr)) : MetaM Json := do
  let mut queue : Array Pending := #[]
  let mut uses := #[]
  for (label,t) in roots do
    let path := s!"{decl}.{label}"
    let s ← describe t path
    let (next,id) ← reserve queue ⟨s,path,#[]⟩
    queue := next
    uses := uses.push <| Json.mkObj [("site",toJson path),("ref",toJson id),
      ("alias",toJson s.alias),("arguments",.arr (← spellings s path 25)),("direction",toJson (if label == "result" then "out" else "in"))]
  let mut nodes := #[]
  let mut count := 0
  while nodes.size < queue.size do
    let some item := queue[nodes.size]? | throwError "{decl} - queue"
    let s := item.shape
    let (fields,proofs,ctors) ← members s item.path
    let mut links := #[]
    for edge in fields do
      count := count + 1
      if count > 512 then throwError "{item.path} - edge budget"
      let path := item.path ++ "." ++ edge.label
      let target ← describe edge.target path
      let ancestors := item.ancestors.push (s.head,s.key)
      let (next,id) ← reserve queue ⟨target,path,ancestors⟩
      queue := next
      let choices ← if edge.parent.isSome then parentChoices target else pure #[]
      links := links.push <| Json.mkObj [("label",toJson edge.label),("kind",toJson edge.kind),
        ("ref",toJson id),("alias",toJson target.alias),("projection",toJson edge.projection),
        ("parent",toJson edge.parent),("choices",toJson choices)]
    nodes := nodes.push <| Json.mkObj [("key",s.key),("constructors",toJson ctors),
      ("edges",.arr links),("erased",.arr proofs),("flags",toJson (flags s proofs))]
  return Json.mkObj [("source",← origin decl),("uses",.arr uses),("nodes",.arr nodes)]

private def inspect (n : Name) : MetaM Json := do
  let .defnInfo d ← getConstInfo n | throwError "{n} - not a definition"
  unless d.safety == .safe && d.levelParams.isEmpty do throwError "{n} - open or unsafe definition"
  forallTelescope d.type fun xs result => do
    let mut sites := #[]
    for i in [:xs.size] do
      sites := sites.push (s!"parameters[{i}]",← inferType xs[i]!)
    walk n (sites.push ("result",result))

private def authorize (n : Name) : MetaM Json := do
  let .defnInfo d ← getConstInfo n | throwError "{n} - missing checked constructor"
  unless n == ``Probe.accept && d.safety == .safe && d.levelParams.isEmpty do
    throwError "{n} - unapproved checked constructor"
  forallTelescope d.type fun xs result => do
    unless xs.size == 2 &&
        (← inferType xs[0]!) == mkConst ``Nat && (← inferType xs[1]!) == mkConst ``Nat &&
        result.isAppOfArity ``Option 1 && result.appArg! == mkConst ``Probe.CheckedNat do
      throwError "{n} - checked constructor signature"
    return Json.mkObj [("source",← origin n), ("alias",toJson ``Probe.CheckedNat),
      ("target",(← describe result.appArg! s!"{n}.result").key),("parameters",toJson ["Nat","Nat"])]

private def observe (path : String) (action : MetaM Json) : MetaM Json := do
  try return Json.mkObj [("path",toJson path),("ok",← action)]
  catch ex =>
    let reason ← ex.toMessageData.toString
    return Json.mkObj [("path",toJson path),("error",toJson reason)]

private def declarations := #[``Probe.natChain, ``Probe.textChain, ``Probe.directChain, ``Probe.outline,
  ``Probe.tree, ``Probe.entries, ``Probe.Nested.nested, ``Probe.box, ``Probe.phantom,
  ``Probe.both, ``Probe.left, ``Probe.right, ``Probe.inherited, ``Probe.first, ``Probe.second,
  ``Probe.repeated, ``Probe.ambiguous, ``Probe.bare, ``Probe.hidden, ``Probe.checked,
  ``Probe.unchecked, ``Probe.nestedChecked, ``Probe.indexed,
  ``Cases.width3, ``Cases.width4, ``Cases.computed, ``Cases.standard, ``Cases.substituted,
  ``Cases.hiddenResource, ``Cases.hiddenCallback, ``Cases.sibling, ``Cases.hiddenChecked,
  ``Cases.resultOnly, ``Cases.openType, ``Cases.concealed, ``Cases.nestedBox, ``Cases.ordered, ``Cases.twice, ``Cases.oversized, ``Cases.proofArgument, ``Cases.swapAliases]

private def controls : MetaM (Array Json) := do
  let mut rs := #[]
  let openVar ← mkFreshExprMVar (mkSort .one)
  let mut deep := mkConst ``Nat
  for _ in [:26] do deep := mkApp (mkConst ``Option [.zero]) deep
  for (path,expr) in #[("arity",mkConst ``Probe.Box), ("variable",mkBVar 0),
        ("metavariable",openVar), ("level",mkConst ``Option [.param `u]),
        ("depth",deep), ("universe",mkApp (mkConst ``Option [.one]) (mkSort .one))] do
    let site := "Controls." ++ path
    rs := rs.push (← observe site do return (← describe expr site).key)
  rs := rs.push (← observe "Controls.choice" (authorize ``Cases.badChoice))
  rs := rs.push (← observe "Controls.growth" do
    let start ← describe (mkApp (mkConst ``Probe.Box) (mkConst ``Nat)) "Controls.growth"
    let larger ← describe (mkApp (mkConst ``Probe.Box) start.term) "Controls.growth"
    let _ ← reserve #[] ⟨larger,"Controls.growth",#[(start.head,start.key)]⟩
    return larger.key)
  return rs

run_meta do
  let rows ← declarations.mapM (fun n => observe n.toString (inspect n))
  let report := Json.mkObj [("schemaVersion",toJson 1),("declarations",.arr rows),
    ("controls",.arr (← controls)),("constructor",← authorize ``Probe.accept)]
  IO.println report.compress
end Diagnostic
