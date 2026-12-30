import Lean
import Corpus
open Lean Meta

-- A closed-world oracle for the fixture only. Keep structural edges, type
-- arguments and proof erasure distinct. No source scanning or field parsing.
private def aliases := [``Probe.A, ``Probe.B, ``Probe.NatChain, ``Probe.TextChain,
  ``Probe.TreeBox, ``Probe.TreeTag, ``Probe.TreeEntries, ``Probe.LeftNat, ``Probe.RightNat,
  ``Probe.NatChild, ``Probe.NatParent, ``Probe.Ambiguous, ``Probe.CheckedNat, ``Probe.Hidden]

private def expand (e : Expr) : MetaM Expr := do
  if let some n := e.constName? then
    if aliases.contains n then
      let .defnInfo d ← getConstInfo n | throwError "missing alias"
      unless d.safety == .safe && (← isDefEq e d.value) do throwError "bad alias"
      return d.value
  return e

private partial def key (e : Expr) : MetaM Json := do
  let e ← expand e
  if e.hasFVar || e.hasMVar || e.hasLooseBVars then throwError "open edge"
  let .const head levels := e.getAppFn | throwError "expected a constant application"
  unless levels.all (fun l => l == .zero) do throwError "fixture expects universe zero"
  -- Stop before inspecting dependent arguments. This study refuses both.
  if head == ``Fin || head == ``Probe.Indexed then return Json.mkObj [("unsupported", toJson head)]
  let args ← e.getAppArgs.mapM key
  return Json.mkObj [("head", toJson head), ("levels", toJson levels.length), ("args", .arr args)]

private def inspectType (input : Expr) : MetaM (Json × Array Expr) := do
  let t ← expand input
  let .const head levels := t.getAppFn | throwError "missing head"
  if head == ``Fin || head == ``Probe.Indexed then
    return (Json.mkObj [("key", ← key t)], #[])
  let args := t.getAppArgs
  let mut candidates := #[]
  for a in aliases do
    if ← withoutModifyingState (isDefEq (mkConst a) t) then candidates := candidates.push a
  let mut fields := #[]
  let mut pending := args
  let builtin := [``Option, ``Prod, ``Array, ``Nat, ``String, ``Bool].contains head
  if !builtin then
    let info ← getConstInfoInduct head
    unless info.numIndices == 0 && info.numParams == args.size do throwError "nonuniform application"
    for ctor in info.ctors do
      let signature ← inferType (mkAppN (mkConst ctor levels) args)
      let (members, edges) ← forallTelescope signature fun xs result => do
        unless ← isDefEq t result do throwError "wrong constructor result"
        let mut members := #[]
        let mut edges := #[]
        for x in xs do
          let type ← inferType x
          let name := (← x.fvarId!.getDecl).userName
          let proof ← isProp type
          if !proof then edges := edges.push type
          members := members.push <| Json.mkObj [("ctor", toJson ctor), ("field", toJson name),
            ("edge", ← if proof then pure Json.null else key type)]
        return (members, edges)
      fields := fields ++ members
      pending := pending ++ edges
  return (Json.mkObj [("key", ← key t), ("aliases", toJson candidates), ("fields", .arr fields),
    ("builtin", toJson builtin)], pending)

run_meta do
  let mut queue := #[]
  let mut roots := #[]
  for n in [``Probe.natChain, ``Probe.textChain, ``Probe.directChain, ``Probe.outline,
      ``Probe.tree, ``Probe.entries, ``Probe.Nested.nested, ``Probe.box, ``Probe.phantom,
      ``Probe.both, ``Probe.left, ``Probe.right, ``Probe.inherited, ``Probe.first,
      ``Probe.second, ``Probe.repeated, ``Probe.ambiguous, ``Probe.bare, ``Probe.hidden,
      ``Probe.checked, ``Probe.unchecked, ``Probe.nestedChecked, ``Probe.indexed] do
    let .forallE _ input _ _ := (← getConstInfo n).type | throwError "missing input"
    queue := queue.push input
    let alias := input.constName?.filter (aliases.contains ·)
    roots := roots.push <| Json.mkObj [("site",toJson n),("key",← key input),("alias",toJson alias)]
  let mut seen := #[]
  let mut nodes := #[]
  while !queue.isEmpty do
    let t ← expand queue.back!
    queue := queue.pop
    if seen.contains t then continue
    if seen.size >= 128 then throwError "unbounded fixture graph"
    seen := seen.push t
    let (node, children) ← inspectType t
    nodes := nodes.push node
    queue := queue ++ children
  IO.println (Json.mkObj [("roots", .arr roots), ("nodes", .arr nodes)]).compress
