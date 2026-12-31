using System.Numerics;
using System.Runtime.CompilerServices;
using VoGraph;
using static Caller.Make;

namespace Caller;

/// <summary>
/// Deterministic disposal, and what the collector does with a View nobody
/// disposed. Dispose closes a token at once on the owning thread and never
/// throws. A finalizer runs on the finalizer thread, which the package
/// refuses, so it only queues its token. The owning thread closes the queued
/// tokens at its next call.
/// </summary>
internal static class DisposalSuite
{
    private static readonly Dictionary<string, object?> Tree = Branch(Leaf(3), Leaf(BigInteger.Pow(2, 70)), Branch(Leaf(5)));

    public static void Run(string root)
    {
        var package = Check.Package(root);
        var copies = new Copies(package);
        var views = new Views(package);
        (ulong, ulong) Held() => (views.Counts().Owners, views.Counts().Live);

        // using closes at the end of the scope, the borrow before its root.
        using (var scoped = views.Root(Views.Tree, Tree))
        {
            using var child = views.Child(scoped, 1);
            Check.That(Held() == (1, 2), "an owner and its borrow are open inside the scope");
            Check.Same(views.Snapshot(child, "tree"), Leaf(BigInteger.Pow(2, 70)), "the borrow is readable inside the scope");
        }
        Check.That(Held() == (0, 0), "leaving the scope closed both at once");

        // An exception that unwinds past a using still closes its owner.
        try
        {
            using var doomed = views.Root(Views.Tree, Tree);
            throw new InvalidOperationException("caller error");
        }
        catch (InvalidOperationException)
        {
            Check.That(Held() == (0, 0), "an exception unwinding past a using closes the owner");
        }

        // Dispose can be repeated, and it never throws.
        var twice = views.Root(Views.Tree, Tree);
        twice.Dispose();
        twice.Dispose();
        Check.That(!twice.IsOpen && Held() == (0, 0), "a second Dispose does nothing");
        Check.Refused("a snapshot through a disposed View", () => views.Snapshot(twice, "tree"));
        var anchor = views.Root(Views.Tree, Tree);
        var stale = views.Child(anchor, 0);
        anchor.Dispose();
        stale.Dispose();
        Check.That(!stale.IsOpen && Held() == (0, 0), "disposing a borrow after its anchor is quiet");
        // Close is the same act and reports a refusal. Dispose reports nothing.
        anchor = views.Root(Views.Tree, Tree);
        stale = views.Child(anchor, 0);
        anchor.Close();
        Check.Refused("closing a borrow after its anchor", () => stale.Close(), Views.Stale);
        stale.Forget();
        // A View may be disposed inside its own visit block.
        var visited = views.Root(Views.Tree, Tree);
        views.Visit(visited, () => visited.Dispose());
        Check.That(!visited.IsOpen && Held() == (0, 0), "a View disposed inside its own visit block is closed");

        // Dispose on another thread cannot call the package. It queues the token.
        var elsewhere = views.Root(Views.Tree, Tree);
        var thread = new Thread(elsewhere.Dispose);
        thread.Start();
        thread.Join();
        Check.That(!elsewhere.IsOpen && views.Pending == 1, "Dispose on another thread queues the token and does not throw");
        Check.That(Held() == (0, 0), "the owning thread closes it at its next call");

        // A View nobody disposed is closed after the collector finds it.
        Drop(views, 500);
        Collect();
        Check.That(views.Pending == 500, "500 dropped roots are queued by their finalizers");
        Check.That(Held() == (0, 0), "and closed at the next call");
        // A disposed View has no finalizer left to run.
        DisposeAll(views, 200);
        Collect();
        Check.That(views.Pending == 0 && Held() == (0, 0), "a disposed View queues nothing when it is collected");

        // A borrowed child keeps the object of its anchor alive.
        var borrowed = ChildOfDroppedRoot(views);
        var grandchild = GrandchildOfDroppedRoot(views);
        Collect();
        Check.That(views.Pending == 0, "no anchor of a referenced borrow was collected");
        Check.Same(views.Snapshot(borrowed!, "tree"), Leaf(BigInteger.Pow(2, 70)), "a borrow is readable when only it is referenced");
        Check.Same(views.Snapshot(grandchild!, "tree"), Leaf(5), "and so is a borrow of a borrow");
        Check.That(views.Counts().Owners == 2, "two roots stay open while their borrows are in use");
        GC.KeepAlive(borrowed);
        GC.KeepAlive(grandchild);
        borrowed = null;
        grandchild = null;
        Collect();
        Check.That(views.Pending > 0, "dropping the borrows lets their roots be collected");
        Check.That(Held() == (0, 0), "and closed");
        // A retained child owns itself, so its source can go.
        var kept = RetainedOfDroppedRoot(views);
        Collect();
        Check.That(views.Counts().Owners == 1, "the source of a retained child is collected and closed");
        Check.Same(views.Snapshot(kept, "tree"), Leaf(BigInteger.Pow(2, 70)), "the retained child is still readable");
        kept.Dispose();

        // The collector may run at any allocation. Calls in progress are unaffected.
        for (var round = 0; round < 200; round++)
        {
            using var owner = views.Root(Views.Tree, Tree);
            GC.Collect(0);
            using var inner = views.Child(owner, 2);
            var seen = views.Visit(owner, () =>
            {
                GC.Collect();
                return views.Snapshot(inner, "tree");
            });
            if (!Values.Same(seen, Branch(Leaf(5)))) Check.That(false, "a snapshot during collection");
        }
        Check.That(Held() == (0, 0), "200 rounds with collections left nothing open");
        var wide = Rec(("kind", "children"), ("xs", Enumerable.Range(0, 2000).Select(index => (object?)Leaf(BigInteger.Pow(2, 64) + index)).ToArray()));
        Check.Same(copies.Call("tree", wide), wide, "a wide copy is exact");
        for (var index = 0; index < 2000; index++) copies.Call("checked", Rec(("item", BigInteger.Pow(2, 80) + index), ("count", 1)));
        Check.That(copies.Live == 0, "2,000 copies leave nothing live");

        // A context is disposable too. Dispose destroys it with whatever it still holds.
        Views scopedContext;
        using (scopedContext = new Views(package))
        {
            var left = scopedContext.Root(Views.Tree, Tree);
            Check.That(scopedContext.Counts().Owners == 1, "a second context holds one owner");
            left.Forget();
        }
        Check.That(!scopedContext.IsOpen, "leaving the scope destroyed the context and its owner");
        // Inside a visit block the context is busy. Dispose leaves it open and does not throw.
        var busy = views.Root(Views.Tree, Tree);
        views.Visit(busy, views.Dispose);
        Check.That(views.IsOpen, "Dispose inside a visit block leaves the context open");
        Check.CountRefusal("native");
        busy.Dispose();

        Collect();
        Check.That(Held() == (0, 0), "nothing is open at the end");
        Check.That(views.Destroy() == Views.Ok, "the context is destroyed");
        Check.Report("disposal", new() { ["live"] = copies.Live });
    }

    private static void Collect()
    {
        GC.Collect();
        GC.WaitForPendingFinalizers();
        GC.Collect();
    }

    // Separate methods, never inlined, so no local of the caller keeps these objects alive.
    [MethodImpl(MethodImplOptions.NoInlining)]
    private static void Drop(Views views, int count)
    {
        for (var index = 0; index < count; index++) views.Root(Views.Tree, Tree);
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    private static void DisposeAll(Views views, int count)
    {
        for (var index = 0; index < count; index++)
        {
            var owner = views.Root(Views.Tree, Tree);
            var child = views.Child(owner, 0);
            child.Dispose();
            owner.Dispose();
        }
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    private static View? ChildOfDroppedRoot(Views views) => views.Child(views.Root(Views.Tree, Tree), 1);

    [MethodImpl(MethodImplOptions.NoInlining)]
    private static View? GrandchildOfDroppedRoot(Views views) => views.Child(views.Child(views.Root(Views.Tree, Tree), 2), 0);

    [MethodImpl(MethodImplOptions.NoInlining)]
    private static View RetainedOfDroppedRoot(Views views) => views.Retain(views.Child(views.Root(Views.Tree, Tree), 1));
}
