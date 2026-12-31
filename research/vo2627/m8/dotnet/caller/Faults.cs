using System.Runtime.InteropServices;
using System.Text.Json;
using VoGraph;
using static Caller.Make;

namespace Caller;

/// <summary>
/// What the package holds when a .NET process or a visit block ends abruptly.
/// Each scenario is one process, started by the harness, which records how
/// the process ended and the line a handler printed.
///
/// .NET raises ProcessExit when a program returns or calls Environment.Exit,
/// and UnhandledException before it stops for an exception nobody caught.
/// The handler records which thread it runs on. On the owning thread it asks
/// the package how many owners it holds, checks that the context still
/// serves a new root, and destroys it. Status 0 means the package let go of
/// everything. Status 7 means a view was still pinned.
/// </summary>
internal static class Faults
{
    [DllImport("libc", SetLastError = true)]
    private static extern int kill(int pid, int signal);

    public static void Run(string root, string scenario)
    {
        var views = new Views(new Package(root));
        var tree = Branch(Leaf(7), Leaf(9));
        var rootView = views.Root(Views.Tree, tree);
        var child = views.Child(rootView, 0);
        var note = new Dictionary<string, object?>();
        var owner = Environment.CurrentManagedThreadId;
        var printed = false;
        void Shutdown(string hook)
        {
            if (printed) return;
            printed = true;
            var onOwningThread = Environment.CurrentManagedThreadId == owner;
            var line = new Dictionary<string, object?>(note) { ["shutdown"] = hook, ["onOwningThread"] = onOwningThread };
            // A handler on another thread is a stranger to the package and can clean up nothing.
            if (onOwningThread)
            {
                var before = views.Counts();
                bool usable;
                using (var probe = views.Root(Views.Tree, tree)) usable = Values.Same(views.Snapshot(probe, "tree"), tree);
                line["ownersHeld"] = before.Owners;
                line["slotsHeld"] = before.Live;
                line["usable"] = usable;
                line["destroy"] = views.Destroy();
            }
            Console.WriteLine(JsonSerializer.Serialize(line));
            Console.Out.Flush();
        }
        AppDomain.CurrentDomain.ProcessExit += (_, _) => Shutdown("ProcessExit");
        AppDomain.CurrentDomain.UnhandledException += (_, _) => Shutdown("UnhandledException");
        bool Readable() => Values.Same(views.Snapshot(rootView, "tree"), tree) && Values.Same(views.Snapshot(child, "tree"), Leaf(7));
        // What the caller of Visit sees: nothing, or the type of what was thrown.
        void Outcome(Action attempt)
        {
            try
            {
                attempt();
                note["raised"] = null;
            }
            catch (Exception error)
            {
                note["raised"] = error.GetType().Name;
            }
        }

        switch (scenario)
        {
            case "return":
                // The program ends with an owner and a borrow still open.
                break;
            case "disposed":
                // The program closes what it opened, on the owning thread, before it ends.
                child.Dispose();
                rootView.Dispose();
                note["ownersAfterDispose"] = views.Counts().Owners;
                note["destroyBeforeExit"] = views.Destroy();
                break;
            case "exit":
                Environment.Exit(7);
                break;
            case "uncaught":
                throw new InvalidOperationException("uncaught in the caller");
            case "stack":
                Deep(0);
                break;
            case "failfast":
                Environment.FailFast("stopped by FailFast");
                break;
            case "throw-in-block":
                Outcome(() => views.Visit(rootView, () => throw new ArgumentException("thrown inside a visit")));
                note["readableAfter"] = Readable();
                break;
            case "error-in-block":
                views.Visit(rootView, () => throw new InvalidOperationException("uncaught, thrown inside a visit"));
                break;
            case "exit-in-block":
                // Environment.Exit does not return. ProcessExit runs while the package still pins the view.
                views.Visit(rootView, () => Environment.Exit(9));
                break;
            case "stack-in-block":
                views.Visit(rootView, () => Deep(0));
                break;
            case "signal-in-block":
                // .NET handles SIGTERM on another thread and raises ProcessExit there.
                views.Visit(rootView, () =>
                {
                    kill(Environment.ProcessId, 15);
                    Thread.Sleep(5000);
                });
                break;
            case "unguarded-throw":
                // Without the client's catch, the exception meets the package's frame.
                Outcome(() => views.VisitUnguarded(rootView, () => throw new ArgumentException("thrown inside a visit")));
                break;
            default:
                Console.Error.WriteLine("Unknown scenario");
                Environment.Exit(2);
                break;
        }
    }

    private static int Deep(int depth) => Deep(depth + 1) + 1;

    /// <summary>
    /// Scripts for the unload measurement. Both do the same work and end
    /// normally. "client" is the package as it is: it never frees a library.
    /// "freeing" is the control: it frees both handles before it ends.
    /// </summary>
    public static int Unload(string root, string mode)
    {
        var package = new Package(root);
        var tree = Leaf(7);
        var copied = Values.Same(new Copies(package).Call("tree", tree), tree);
        var views = new Views(package);
        bool read;
        using (var view = views.Root(Views.Tree, tree)) read = Values.Same(views.Snapshot(view, "tree"), tree);
        // The session is gone before anything is unloaded.
        if (!copied || !read || views.Destroy() != 0) return 3;
        static string[] Mapped() => File.ReadLines("/proc/self/maps")
            .Select(line => Path.GetFileName(line.Split(' ', StringSplitOptions.RemoveEmptyEntries)[^1]))
            .Where(name => name.StartsWith("libvo_") || name == "libleanshared.so").Distinct().Order(StringComparer.Ordinal).ToArray();
        var before = Mapped();
        if (mode == "freeing")
            foreach (var handle in package.Handles.Values) NativeLibrary.Free(handle);
        // Which of the package's libraries are still mapped when the program ends.
        Console.WriteLine(JsonSerializer.Serialize(new Dictionary<string, object?> { ["mode"] = mode, ["mappedBefore"] = before, ["mappedAfter"] = Mapped() }));
        return 0;
    }
}
