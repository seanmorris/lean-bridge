"""Check paths, ownership of copies, and recovery at Python graph limits."""
from dataclasses import replace
import lean_recursive as api
from lean_recursive import checked


leaf = api.TreeLeaf(api.Scalars(
    None, True, 1, 1, 1, 1, 1, 1, 1, 1, 42, 0, 0.0, 0.0, "apple", b"1", "a", 0, 0))
bad = api.TreeLeaf(replace(leaf.payload, natural=-1))
expected = checked.Issue("conversion", 1, path=("children", 0, "payload", "natural"))
assert checked.JoinTreesInput.try_create(api.empty(), api.TreeBranch([bad])) == expected

root = api.TreeBranch([leaf, leaf])
snapshot = checked.TreeInput.create(INPUT_KEYWORD=root)
original = api.tree(INPUT_KEYWORD=root)
root.children[0] = api.empty()
copy = snapshot.call()
assert copy == original and copy is not original
assert copy.children[0] is not leaf
assert copy.children[0].payload is not leaf.payload
assert copy == snapshot.call()

assert checked.ForestInput.try_create([leaf] * 262145).kind == "budget"
chain = api.SpineLeaf(42)
for _ in range(130):
    chain = api.SpineNext(chain)
assert checked.SpineInput.try_create(chain).kind == "budget"
assert checked.TreeInput.create(api.empty()).call() == api.empty()
print("ok")
