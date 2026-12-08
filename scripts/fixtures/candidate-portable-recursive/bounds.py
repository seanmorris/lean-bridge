from lean_structured import TreeBranch, TreeLeaf, call_recursive

for n in [0, (1 << 130) + 7]:
    tree = TreeBranch([TreeLeaf(n)])
    seen = []
    def visit(value):
        seen.append(value.children[0].value)
        return TreeBranch([value, TreeLeaf(seen[-1] + 1)])
    result = call_recursive(tree, visit)
    assert seen == [n]
    print(seen[0], result.children[0].children[0].value, result.children[1].value, sep=",")
