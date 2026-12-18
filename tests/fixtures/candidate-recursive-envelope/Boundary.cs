using System;
using LeanBridge.Recursive;

internal static class Program
{
    private static TreeBranch Empty() => new(Array.Empty<Tree>());
    private static Envelope Wrap(Tree tree) => new(tree, Array.Empty<Tree[]>(), Option<Tree>.None,
        Result<(Tree, Tree), string>.Err("unused"), Option<Option<Unit>>.None);
    private static void Check(bool ok) { if (!ok) throw new Exception("Envelope.tree mismatch"); }
    private static void RoundTrip(int depth)
    {
        TreeBranch input = Empty();
        for (int i = 0; i < depth; i++) input = new TreeBranch(new Tree[] { input });
        var argument = Wrap(input);
        var result = Api.Envelope(argument);
        Check(!ReferenceEquals(argument, result));
        var actual = (TreeBranch)result.Tree;
        for (int i = depth; i >= 0; i--)
        {
            Check(!ReferenceEquals(input, actual));
            Check(actual.Children.Length == (i == 0 ? 0 : 1));
            if (i == 0) break;
            Check(!ReferenceEquals(input.Children, actual.Children));
            var next = (TreeBranch)input.Children[0];
            input.Children[0] = Empty();
            input = next;
            actual = (TreeBranch)actual.Children[0];
        }
    }
    public static void Main()
    {
        RoundTrip(0); Console.WriteLine("envelope/empty=0");
        RoundTrip(12); Console.WriteLine("envelope/nested=12");
        var children = new Tree[1]; var cycle = new TreeBranch(children); children[0] = cycle;
        var invalid = Wrap(cycle);
        try { Api.Envelope(invalid); throw new Exception("Accepted cyclic field"); }
        catch (ArgumentException e) when (e.Message.Contains("Cyclic copied input", StringComparison.Ordinal)) {}
        Console.WriteLine("envelope/cycle=rejected");
        RoundTrip(0); Console.WriteLine("envelope/recovered=0");
    }
}
