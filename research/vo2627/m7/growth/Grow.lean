import Cases

namespace GrowthProbe

def tree (x : Probe.Tree) : Probe.Tree :=
  match x with
  | .leaf n => if n ≤ 131071 then .children (Array.replicate n (.leaf 0)) else .children #[x]
  | _ => .children #[x]

def outline (x : Probe.Outline) : Probe.Outline :=
  .node ⟨#[x]⟩

def nested (x : Probe.Nested.Tree) : Probe.Nested.Tree :=
  .branch ⟨#[("child", x)]⟩

private def repeated : Nat → String
  | 0 => ""
  | n + 1 =>
    let k := (n + 1) / 2
    let half := repeated k
    if (n + 1) % 2 == 0 then half ++ half else half ++ half ++ "x"
termination_by n => n
decreasing_by omega

def standard (x : Cases.EqBox String) : Cases.EqBox String :=
  ⟨repeated (min (x.item.toNat?.getD 0) 16777216)⟩

end GrowthProbe
