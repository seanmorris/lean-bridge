using System;
using LeanBridge.Recursive;
using LeanBridge.Recursive.Checked;

var empty = Api.Empty();
var leaf = new TreeLeaf(new Scalars(default, true, 1, 1, 1, 1, 1, 1, 1, 1,
    42, 0, 0f, 0d, "apple", [1], new System.Text.Rune('a'), 0, 0));
var bad = new TreeLeaf(leaf.Payload with { Natural = -1 });
if (JoinTreesInput.TryCreate(empty, new TreeBranch([bad]), out var invalid, out var problem)
    || invalid is not null || problem.Argument != 1 || problem.Kind != IssueKind.Conversion
    || problem.Path is not ["Children", 0, "Payload", "Natural"])
    throw new Exception("Lost the negative number's location");

try { TreeInput.Create(root: bad); throw new Exception("Accepted negative Nat"); }
catch (ValidationException e) when (e.Issue.Path is ["Payload", "Natural"]) { }

var tree = new TreeBranch([leaf, leaf]);
var saved = TreeInput.Create(root: tree);
var ordinary = Api.Tree(root: tree);
leaf.Payload.Bytes[0] = 2;
tree.Children[0] = empty;
var first = (TreeBranch)saved.Call();
if (first != ordinary) throw new Exception("Did not copy the original graph");
((TreeLeaf)first.Children[1]).Payload.Bytes[0] = 3;
if (saved.Call() != ordinary) throw new Exception("Shared result storage");

if (ForestInput.TryCreate(new Tree[262145], out _, out var issue)
    || issue.Kind != IssueKind.Budget) throw new Exception("Missing node budget");

Spine chain = new SpineLeaf(42);
for (int i = 0; i < 127; ++i) chain = new SpineNext(chain);
var grow = GrowInput.Create(chain);
try { grow.Call(); throw new Exception("Output limit ignored"); }
catch (ArgumentException) { }
for (int i = 0; i < 3; ++i) chain = new SpineNext(chain);
if (SpineInput.TryCreate(chain, out _, out var limit) || limit.Kind != IssueKind.Budget)
    throw new Exception("Missing depth limit");
if (TreeInput.Create(empty).Call() != empty) throw new Exception("Recovery failed");
