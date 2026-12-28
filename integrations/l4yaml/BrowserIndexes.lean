/- The browser runtime only links Init. Use the array operations proved equal
   to the two hash indexes by L4YAML.Parser.AnchorIndex. No extra storage is
   needed because each index is already parameterized by its source array. -/
namespace L4YAML

structure DeclaredIndex (_names : Array String) where
  deriving Repr

def DeclaredIndex.empty : DeclaredIndex #[] := {}
def DeclaredIndex.push {names : Array String} (_ : DeclaredIndex names)
    (name : String) : DeclaredIndex (names.push name) := {}
def DeclaredIndex.contains {names : Array String} (_ : DeclaredIndex names) (n : String) : Bool :=
  names.any (fun m => m == n)

theorem DeclaredIndex.contains_eq_any {names : Array String} (idx : DeclaredIndex names) (n : String) :
    idx.contains n = names.any (fun m => m == n) := rfl

def anchorsLookup (anchors : Array (String × YamlValue)) (name : String) : Option YamlValue :=
  anchors.findSome? (fun (n, val) => if n == name then some val else none)

structure AnchorIndex (_anchors : Array (String × YamlValue)) where
  deriving Repr

def AnchorIndex.empty : AnchorIndex #[] := {}
def AnchorIndex.push {anchors : Array (String × YamlValue)} (_ : AnchorIndex anchors)
    (name : String) (v : YamlValue) : AnchorIndex (anchors.push (name, v)) := {}
def AnchorIndex.find? {anchors : Array (String × YamlValue)} (_ : AnchorIndex anchors)
    (name : String) : Option YamlValue := anchorsLookup anchors name

theorem AnchorIndex.find?_eq {anchors : Array (String × YamlValue)} (idx : AnchorIndex anchors)
    (name : String) : idx.find? name = anchorsLookup anchors name := rfl
