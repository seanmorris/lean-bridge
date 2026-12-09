import lean_recursive as api


def wrap(tree):
    return api.Envelope(tree, (), None, api.Err("field probe"), None)


def branch(children=()):
    return api.TreeBranch(children)


def depth(tree):
    n = 0
    while tree.children:
        tree, = tree.children
        n += 1
    return n


if __EDGE__:
    tree = branch()
    for _ in range(12):
        tree = branch((tree,))
    assert depth(api.envelope(wrap(tree)).tree) == 12
    try:
        api.envelope(wrap(object()))
    except TypeError:
        assert depth(api.envelope(wrap(branch())).tree) == 0
    else:
        raise AssertionError("accepted a non-tree in Envelope.tree")
    print("envelope-tree:0,12;recovered:0")
else:
    children = [branch()]
    original = wrap(branch(children))
    result = api.envelope(original)
    children.clear()
    assert result is not original and result.tree is not original.tree
    assert depth(result.tree) == 1 and depth(original.tree) == 0
    print("recursive-packet:2")
