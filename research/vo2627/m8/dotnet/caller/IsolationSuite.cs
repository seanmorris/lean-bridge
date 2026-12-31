using System.Collections.Concurrent;
using System.Numerics;
using System.Runtime.InteropServices;
using VoGraph;
using static Caller.Make;

namespace Caller;

/// <summary>
/// Who may use a loaded package, and what one user can do to another. The
/// package gives itself to the first thread that opens it. In .NET that
/// matters more than elsewhere: the thread pool and every await move work
/// to other threads.
/// </summary>
internal static class IsolationSuite
{
    private static readonly Dictionary<string, object?> Tree = Branch(Leaf(3), Leaf(BigInteger.Pow(2, 70)));

    // What a call did: "ok", the status of a refusal, or the type of an exception.
    private static string Seen(Func<object?> attempt)
    {
        try
        {
            attempt();
            return "ok";
        }
        catch (RefusedException refusal)
        {
            return $"status {refusal.Status}";
        }
        catch (Exception error)
        {
            return error.GetType().Name;
        }
    }

    public static void Run(string root, string otherRoute)
    {
        var package = Check.Package(root);
        var copies = new Copies(package);
        var views = new Views(package);
        var rootView = views.Root(Views.Tree, Tree);
        bool Works() => Values.Same(copies.Call("tree", Tree), Tree) && Values.Same(views.Snapshot(rootView, "tree"), Tree);
        Check.Recover = () => Check.That(Works(), "the first user still works");
        string[] Three() => [Seen(() => copies.Call("tree", Tree)), Seen(() => new Views(package)), Seen(() => views.Snapshot(rootView, "tree"))];
        string[] refusedThreeWays = ["status 5", "status 5", "IsolationException"];
        void Count()
        {
            Check.CountRefusal("native");
            Check.CountRefusal("native");
            Check.CountRefusal("dotnet");
            Check.Recover!();
        }

        // One runtime serves both libraries, whichever loaded first.
        var identities = package.RuntimeIdentities();
        Check.That(identities.Copies == identities.Views && identities.Copies != 0, "both libraries report one Lean runtime");
        var again = new Package(package.Root, string.Join(",", package.Order.Reverse()));
        Check.That(again.RuntimeIdentities() == identities, "a second Package object reaches the same libraries and runtime");
        Check.Same(new Copies(again).Call("tree", Tree), Tree, "and its copies work beside the first");

        // Another thread. The package answers status 5 to it, and the client
        // refuses a View call itself, because closing queued tokens needs the owner.
        string[] observed = [];
        var thread = new Thread(() => observed = Three());
        thread.Start();
        thread.Join();
        Check.That(observed.SequenceEqual(refusedThreeWays), $"another thread is refused three ways: {string.Join(", ", observed)}");
        Count();

        // The thread pool is another thread.
        observed = Task.Run(Three).GetAwaiter().GetResult();
        Check.That(observed.SequenceEqual(refusedThreeWays), $"a thread pool task is refused three ways: {string.Join(", ", observed)}");
        Count();

        // After an await, a console program continues on a thread pool thread.
        var owner = Environment.CurrentManagedThreadId;
        async Task<(bool Moved, string[] Seen)> AfterAwait()
        {
            await Task.Yield();
            return (Environment.CurrentManagedThreadId != owner, Three());
        }
        var afterAwait = AfterAwait().GetAwaiter().GetResult();
        Check.That(afterAwait.Moved, "the code after an await ran on another thread");
        Check.That(afterAwait.Seen.SequenceEqual(refusedThreeWays), $"and it is refused three ways: {string.Join(", ", afterAwait.Seen)}");
        Count();
        // Parallel loops use the calling thread and others. Only the calling thread is served.
        var answers = new ConcurrentBag<(bool Owner, string Seen)>();
        Parallel.For(0, 16, new ParallelOptions { MaxDegreeOfParallelism = 4 }, _ =>
        {
            Thread.Sleep(5);
            answers.Add((Environment.CurrentManagedThreadId == owner, Seen(() => copies.Call("tree", Tree))));
        });
        Check.That(answers.All(answer => answer.Seen == (answer.Owner ? "ok" : "status 5")), "a parallel loop is served on the owning thread only");
        Check.That(answers.Any(answer => !answer.Owner), "and it did use other threads");
        Check.CountRefusal("native");
        Check.Recover();

        // The copy operations have one switch for the whole process. An open the
        // package refuses, from any caller, closes them for every caller. Views
        // are a separate agreement and stay open.
        Check.That(RawOpen(package, "copies", "probe_open", new string('0', 64)) == 5, "an open with another identity is refused");
        Check.CountRefusal("native");
        Check.That(Seen(() => copies.Call("tree", Tree)) == "status 5", "and it closed the copies for the first user");
        Check.CountRefusal("native");
        Check.Same(views.Snapshot(rootView, "tree"), Tree, "the first user's View is unaffected");
        using (var fresh = views.Root(Views.Tree, Tree)) Check.That(fresh.IsOpen, "and a new View root still opens");
        copies.Open();
        Check.That(Works(), "opening again restores the copies");

        // The other route in the same process. Both routes name their libraries
        // alike, so the second route's libraries bind to the first route's graph
        // module, and the identity the second route asks for is not the one loaded.
        var other = new Package(otherRoute);
        Check.That(other.Constant("PROBE_ID") != package.Constant("PROBE_ID"), "the other route has another identity");
        Check.That(Seen(() => new Copies(other)) == "status 5", "the other route's copies are refused");
        Check.CountRefusal("native");
        var otherViews = Seen(() => new Views(other));
        Check.That(otherViews != "ok", $"the other route's Views are refused too: {otherViews}");
        Check.CountRefusal("native");
        copies.Open();
        Check.That(Works(), "the first route works again after it opens again");

        rootView.Dispose();
        Check.That(views.Destroy() == Views.Ok, "the context is destroyed");
        Check.That(copies.Live == 0, "nothing is live at the end");
        Check.Report("isolation", new() { ["otherRouteViews"] = otherViews, ["live"] = copies.Live });
    }

    /// <summary>
    /// The pattern that works with async code: one dedicated thread opens the
    /// package before any other thread touches it, and every call is sent to
    /// that thread. The main thread and the thread pool are then the strangers.
    /// </summary>
    public static void Dedicated(string root)
    {
        var package = Check.Package(root);
        var work = new BlockingCollection<Action>();
        Copies? copies = null;
        Views? views = null;
        var ownerThread = new Thread(() =>
        {
            copies = new Copies(package);
            views = new Views(package);
            foreach (var item in work.GetConsumingEnumerable()) item();
        });
        ownerThread.Start();
        // Run a function on the owning thread and wait for its result.
        T On<T>(Func<T> function)
        {
            var done = new TaskCompletionSource<T>();
            work.Add(() =>
            {
                try
                {
                    done.SetResult(function());
                }
                catch (Exception error)
                {
                    done.SetException(error);
                }
            });
            return done.Task.GetAwaiter().GetResult();
        }

        Check.Same(On(() => copies!.Call("tree", Tree)), Tree, "a copy sent to the owning thread works");
        // The same from the code after an await, and from many thread pool tasks at once.
        async Task<object?> AfterAwait()
        {
            await Task.Yield();
            return On(() =>
            {
                using var view = views!.Root(Views.Tree, Tree);
                return views.Snapshot(view, "tree");
            });
        }
        Check.Same(AfterAwait().GetAwaiter().GetResult(), Tree, "a View call sent from the code after an await works");
        var results = Task.WhenAll(Enumerable.Range(0, 32).Select(index => Task.Run(() => On(() => copies!.Call("checked", Rec(("item", index), ("count", 1))))))).GetAwaiter().GetResult();
        Check.That(results.Select((result, index) => Values.Same(result, Rec(("item", index), ("count", 1)))).All(same => same), "32 thread pool tasks are served in turn");
        // The thread that started the program is not the owner here.
        Check.That(Seen(() => copies!.Call("tree", Tree)) == "status 5", "the main thread is refused when another thread opened first");
        Check.CountRefusal("native");
        Check.That(Seen(() => views!.Counts()) == "IsolationException", "and its View calls are refused in .NET");
        Check.CountRefusal("dotnet");
        // An exception on the owning thread comes back to the caller.
        Check.That(Seen(() => On(() => copies!.Call("checked", Rec(("item", 1), ("count", 0))))) == "status 4", "a refusal on the owning thread reaches the caller");
        Check.CountRefusal("native");
        var counts = On(() => views!.Counts());
        Check.That(On(() => views!.Destroy()) == Views.Ok && counts.Owners == 0, "the owning thread destroys the context");
        var live = On(() => copies!.Live);
        work.CompleteAdding();
        ownerThread.Join();
        Check.That(live == 0, "nothing is live at the end");
        Check.Report("dedicated", new() { ["live"] = live });
    }

    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate int Open(uint version, [MarshalAs(UnmanagedType.LPStr)] string identity);

    // Ask the package to open with an identity of the caller's choosing.
    private static int RawOpen(Package package, string library, string symbol, string identity) =>
        Marshal.GetDelegateForFunctionPointer<Open>(package.Export(library, symbol))(1, identity);
}
