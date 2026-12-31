using System.Collections.Concurrent;
using System.Runtime.CompilerServices;
using System.Runtime.ExceptionServices;
using System.Runtime.InteropServices;

namespace VoGraph;

/// <summary>A View token as the C interface declares it: four words, passed by value.</summary>
[StructLayout(LayoutKind.Sequential)]
public struct Token
{
    public ulong Runtime, Slot, Generation, Seal;

    public readonly bool IsZero => (Runtime | Slot | Generation | Seal) == 0;
}

/// <summary>
/// What the views of one context share: the runtime pointer, the thread that
/// may use it, and the tokens whose objects went away before they were closed.
/// </summary>
internal sealed unsafe class Session(Package package, nint runtime)
{
    private readonly int _thread = Environment.CurrentManagedThreadId;

    public Package Package { get; } = package;
    public nint Runtime { get; private set; } = runtime;
    public ConcurrentQueue<Token> Pending { get; } = new();
    public bool IsOpen => Runtime != 0;
    public bool OnOwnerThread => Environment.CurrentManagedThreadId == _thread;

    public void Closed() => Runtime = 0;

    /// <summary>
    /// Refuse here what the package would refuse with status 5: a call from a
    /// thread that does not own the context. Then close the queued tokens.
    /// </summary>
    public void Guard()
    {
        if (!OnOwnerThread) throw new IsolationException("The context belongs to the thread that opened it");
        if (!IsOpen) throw new RefusedException(Views.Stale, "the destroyed context");
        ClosePending();
    }

    /// <summary>
    /// A finalizer runs on the finalizer thread, and Dispose may run on any
    /// thread after an await. Neither may call the package, so they queue
    /// the token and the owning thread closes it here.
    /// </summary>
    public void ClosePending()
    {
        var close = (delegate* unmanaged[Cdecl]<void*, Token*, int>)Package.Export("views", "vo_close");
        while (Pending.TryDequeue(out var token)) close((void*)Runtime, &token);
    }
}

/// <summary>
/// A live View token. Dispose closes it at once on the owning thread. If the
/// object is collected first, or disposed on another thread, the owning
/// thread closes the token at its next call.
/// </summary>
public sealed unsafe class View : IDisposable
{
    private readonly View? _anchor;
    private readonly bool _claims;
    private Token _token;

    internal Session Session { get; }

    // The anchor is the view a borrowed child was read from. Holding it here
    // keeps the collector from closing an owner while its borrow is in use.
    internal View(Session session, Token token, View? anchor = null, bool claims = true)
    {
        Session = session;
        _token = token;
        _anchor = anchor;
        _claims = claims;
        if (!claims || token.IsZero) GC.SuppressFinalize(this);
    }

    ~View()
    {
        if (_claims && !_token.IsZero) Session.Pending.Enqueue(_token);
    }

    public Token Token => _token;
    public bool IsOpen => !_token.IsZero;

    /// <summary>A second object with a given token and no claim on it.</summary>
    public View Copy(Token? token = null) => new(Session, token ?? _token, claims: false);

    /// <summary>Drop the token without telling the package.</summary>
    public void Forget()
    {
        _token = default;
        GC.SuppressFinalize(this);
    }

    /// <summary>Close the token and report a refusal. Dispose does the same and reports nothing.</summary>
    public void Close()
    {
        Session.Guard();
        var token = _token;
        var status = ((delegate* unmanaged[Cdecl]<void*, Token*, int>)Session.Package.Export("views", "vo_close"))((void*)Session.Runtime, &token);
        if (status != 0) throw new RefusedException(status, "vo_close");
        _token = token;
        GC.SuppressFinalize(this);
    }

    public void Dispose()
    {
        if (_token.IsZero) return;
        if (_claims)
        {
            if (!Session.OnOwnerThread) Session.Pending.Enqueue(_token);
            else if (Session.IsOpen)
            {
                // A borrow whose anchor has closed answers status 5. There is nothing left to release.
                var token = _token;
                ((delegate* unmanaged[Cdecl]<void*, Token*, int>)Session.Package.Export("views", "vo_close"))((void*)Session.Runtime, &token);
            }
        }
        Forget();
        GC.KeepAlive(_anchor);
    }
}

/// <summary>One View context of M6.</summary>
public sealed unsafe class Views : IDisposable
{
    public const int Ok = 0, Invalid = 1, Limit = 2, Alloc = 3, Rejected = 4, Stale = 5, Missing = 6, Busy = 7;
    public const uint Checked = 1, Tree = 2, Entries = 3, Nested = 4, EntryTrees = 5, HashTrees = 6, NestedTrees = 7;

    private static readonly Dictionary<uint, (string Function, string Type, bool Sited)> Roots = new()
    {
        [Checked] = ("vo_checked", "probe_checked_nat_t", false), [Tree] = ("vo_tree", "probe_tree_t", false),
        [Entries] = ("vo_entries", "probe_tree_entries_t", true), [Nested] = ("vo_nested", "probe_nested_tree_t", true),
        [EntryTrees] = ("vo_entries", "probe_tree_entries_t", true), [HashTrees] = ("vo_entries", "probe_tree_entries_t", true),
        [NestedTrees] = ("vo_nested", "probe_nested_tree_t", true),
    };
    private static readonly Dictionary<string, (string Function, string Type)> Shapes = new(StringComparer.Ordinal)
    {
        ["checked"] = ("vo_snapshot_checked", "probe_checked_nat_t"), ["tree"] = ("vo_snapshot_tree", "probe_tree_t"),
        ["entries"] = ("vo_snapshot_entries", "probe_tree_entries_t"), ["nested"] = ("vo_snapshot_nested", "probe_nested_tree_t"),
    };

    private readonly Package _package;
    private readonly Session _session;

    public Views(Package package)
    {
        _package = package;
        void* runtime = null;
        int status;
        fixed (byte* component = Package.CString(package.Constant("VO_COMPONENT")))
            status = ((delegate* unmanaged[Cdecl]<uint, byte*, void**, int>)package.Export("views", "vo_open"))(uint.Parse(package.Constant("VO_ABI").TrimEnd('u')), component, &runtime);
        if (status != 0) throw new RefusedException(status, "vo_open");
        _session = new Session(package, (nint)runtime);
    }

    public bool IsOpen => _session.IsOpen;
    /// <summary>Tokens queued by finalizers and by Dispose on another thread, not yet closed.</summary>
    public int Pending => _session.Pending.Count;

    private void* Runtime => (void*)_session.Runtime;
    private nint Export(string symbol) => _package.Export("views", symbol);

    public View Root(uint site, object? value)
    {
        if (!Roots.TryGetValue(site, out var root)) throw new ArgumentOutOfRangeException(nameof(site), $"unknown site {site}");
        return RootAt(root.Function, site, value);
    }

    /// <summary>Call a root function with a site it may not serve.</summary>
    public View RootAt(string function, uint site, object? value)
    {
        var root = Roots.Values.First(item => item.Function == function);
        _session.Guard();
        using var memory = new Memory(_package.Schema);
        var input = memory.Block(_package.Schema.Types[root.Type].Size);
        memory.Write(root.Type, value, input, "value");
        Token token = default;
        var status = root.Sited
            ? ((delegate* unmanaged[Cdecl]<void*, uint, byte*, Token*, int>)Export(function))(Runtime, site, input, &token)
            : ((delegate* unmanaged[Cdecl]<void*, byte*, Token*, int>)Export(function))(Runtime, input, &token);
        return Finish(status, function, token);
    }

    public View Retain(View view)
    {
        var source = Owned(view);
        Token token = default;
        return Finish(((delegate* unmanaged[Cdecl]<void*, Token, Token*, int>)Export("vo_retain"))(Runtime, source, &token), "vo_retain", token);
    }

    public View Pass(uint site, View view)
    {
        var source = Owned(view);
        Token token = default;
        return Finish(((delegate* unmanaged[Cdecl]<void*, uint, Token, Token*, int>)Export("vo_pass"))(Runtime, site, source, &token), "vo_pass", token);
    }

    /// <summary>A borrowed child. It expires when its anchor closes.</summary>
    public View Child(View view, long index)
    {
        var source = Owned(view);
        Token token = default;
        return Finish(((delegate* unmanaged[Cdecl]<void*, Token, uint, Token*, int>)Export("vo_child"))(Runtime, source, Index(index), &token), "vo_child", token, view);
    }

    /// <summary>A borrowed value of a dictionary view.</summary>
    public View Lookup(View view, string key)
    {
        var source = Owned(view);
        using var memory = new Memory(_package.Schema);
        Token token = default;
        return Finish(((delegate* unmanaged[Cdecl]<void*, Token, byte*, Token*, int>)Export("vo_lookup"))(Runtime, source, Key(memory, key), &token), "vo_lookup", token, view);
    }

    public View Insert(View view, string key, View part)
    {
        var (source, next) = (Owned(view), Owned(part));
        using var memory = new Memory(_package.Schema);
        Token token = default;
        return Finish(((delegate* unmanaged[Cdecl]<void*, Token, byte*, Token, Token*, int>)Export("vo_insert"))(Runtime, source, Key(memory, key), next, &token), "vo_insert", token);
    }

    public View Remove(View view, string key)
    {
        var source = Owned(view);
        using var memory = new Memory(_package.Schema);
        Token token = default;
        return Finish(((delegate* unmanaged[Cdecl]<void*, Token, byte*, Token*, int>)Export("vo_remove"))(Runtime, source, Key(memory, key), &token), "vo_remove", token);
    }

    public View ReplaceFields(View view, object? value)
    {
        var source = Owned(view);
        using var memory = new Memory(_package.Schema);
        var input = memory.Block(_package.Schema.Types["probe_checked_nat_t"].Size);
        memory.Write("probe_checked_nat_t", value, input, "value");
        Token token = default;
        return Finish(((delegate* unmanaged[Cdecl]<void*, Token, byte*, Token*, int>)Export("vo_replace_fields"))(Runtime, source, input, &token), "vo_replace_fields", token);
    }

    public View ReplaceElement(View view, long index, View part)
    {
        var (source, next) = (Owned(view), Owned(part));
        Token token = default;
        return Finish(((delegate* unmanaged[Cdecl]<void*, Token, uint, Token, Token*, int>)Export("vo_replace_element"))(Runtime, source, Index(index), next, &token), "vo_replace_element", token);
    }

    public View ReplaceVariant(View view, View part)
    {
        var (source, next) = (Owned(view), Owned(part));
        Token token = default;
        return Finish(((delegate* unmanaged[Cdecl]<void*, Token, Token, Token*, int>)Export("vo_replace_variant"))(Runtime, source, next, &token), "vo_replace_variant", token);
    }

    /// <summary>A detached copy of what the view shows. The shape names its C type.</summary>
    public object? Snapshot(View view, string shape)
    {
        ArgumentNullException.ThrowIfNull(shape);
        if (!Shapes.TryGetValue(shape, out var target)) throw new ArgumentException($"unknown shape {shape}", nameof(shape));
        var source = Owned(view);
        using var memory = new Memory(_package.Schema);
        var output = memory.Zeroed(_package.Schema.Types[target.Type]);
        var status = ((delegate* unmanaged[Cdecl]<void*, Token, byte*, int>)Export(target.Function))(Runtime, source, output);
        if (status != 0) throw new RefusedException(status, target.Function);
        try
        {
            return memory.Read(target.Type, output);
        }
        finally
        {
            Memory.Clear(output);
        }
    }

    public (uint Kind, uint Size) Info(View view)
    {
        var source = Owned(view);
        uint kind = 0, size = 0;
        var status = ((delegate* unmanaged[Cdecl]<void*, Token, uint*, uint*, int>)Export("vo_info"))(Runtime, source, &kind, &size);
        if (status != 0) throw new RefusedException(status, "vo_info");
        return (kind, size);
    }

    /// <summary>
    /// Pin a view while the block runs. .NET cannot unwind an exception
    /// through the package's frame: on Linux the process stops. So the
    /// callback catches whatever the block throws, the package returns and
    /// unpins the view, and the same exception is thrown again here.
    /// </summary>
    public void Visit(View view, Action block)
    {
        ArgumentNullException.ThrowIfNull(block);
        var source = Owned(view);
        var state = new VisitState(block);
        var handle = GCHandle.Alloc(state);
        int status;
        try
        {
            status = ((delegate* unmanaged[Cdecl]<void*, Token, delegate* unmanaged[Cdecl]<void*, void>, void*, int>)Export("vo_visit"))(
                Runtime, source, &Guarded, (void*)GCHandle.ToIntPtr(handle));
        }
        finally
        {
            handle.Free();
        }
        state.Error?.Throw();
        if (status != 0) throw new RefusedException(status, "vo_visit");
    }

    public T Visit<T>(View view, Func<T> block)
    {
        ArgumentNullException.ThrowIfNull(block);
        T result = default!;
        Visit(view, () => { result = block(); });
        return result;
    }

    /// <summary>The same call with nothing caught, to show what .NET does then.</summary>
    public void VisitUnguarded(View view, Action block)
    {
        var source = Owned(view);
        var handle = GCHandle.Alloc(new VisitState(block));
        var status = ((delegate* unmanaged[Cdecl]<void*, Token, delegate* unmanaged[Cdecl]<void*, void>, void*, int>)Export("vo_visit"))(
            Runtime, source, &Unguarded, (void*)GCHandle.ToIntPtr(handle));
        handle.Free();
        if (status != 0) throw new RefusedException(status, "vo_visit");
    }

    /// <summary>Move an owner into a ticket. The source view is zeroed.</summary>
    public View Transfer(View view) => Exchange("vo_transfer", view);

    /// <summary>Take the owner a ticket carries. The ticket is zeroed.</summary>
    public View Take(View ticket) => Exchange("vo_take", ticket);

    public void FailAfter(ulong? count)
    {
        _session.Guard();
        ((delegate* unmanaged[Cdecl]<void*, nuint, void>)Export("vo_fail_after"))(Runtime, (nuint)(count ?? ulong.MaxValue));
    }

    public (ulong Owners, ulong Live, ulong Snapshots, ulong Passes) Counts()
    {
        _session.Guard();
        ulong Count(string name) => ((delegate* unmanaged[Cdecl]<void*, nuint>)Export(name))(Runtime);
        return (Count("vo_owners"), Count("vo_live"), Count("vo_snapshots"), Count("vo_passes"));
    }

    /// <summary>Destroy the context. Returns the package's status and never throws for it.</summary>
    public int Destroy()
    {
        _session.Guard();
        var runtime = Runtime;
        var status = ((delegate* unmanaged[Cdecl]<void**, int>)Export("vo_destroy"))(&runtime);
        if (status == 0) _session.Closed();
        return status;
    }

    /// <summary>Destroy the context if this thread owns it and no visit is in progress.</summary>
    public void Dispose()
    {
        if (_session.IsOpen && _session.OnOwnerThread) Destroy();
    }

    private sealed class VisitState(Action block)
    {
        public Action Block { get; } = block;
        public ExceptionDispatchInfo? Error { get; set; }
    }

    [UnmanagedCallersOnly(CallConvs = [typeof(CallConvCdecl)])]
    private static void Guarded(void* user)
    {
        var state = (VisitState)GCHandle.FromIntPtr((nint)user).Target!;
        try
        {
            state.Block();
        }
        catch (Exception error)
        {
            state.Error = ExceptionDispatchInfo.Capture(error);
        }
    }

    [UnmanagedCallersOnly(CallConvs = [typeof(CallConvCdecl)])]
    private static void Unguarded(void* user) => ((VisitState)GCHandle.FromIntPtr((nint)user).Target!).Block();

    private Token Owned(View view)
    {
        ArgumentNullException.ThrowIfNull(view);
        _session.Guard();
        return view.Token;
    }

    private static uint Index(long index) =>
        index is >= 0 and <= uint.MaxValue ? (uint)index : throw new ArgumentOutOfRangeException(nameof(index), "must be between 0 and 4294967295");

    private byte* Key(Memory memory, string key)
    {
        ArgumentNullException.ThrowIfNull(key);
        var block = memory.Block(_package.Schema.Types["probe_scalar_string_t"].Size);
        memory.Write("probe_scalar_string_t", key, block, "key");
        return block;
    }

    private View Finish(int status, string function, Token token, View? anchor = null) =>
        status == 0 ? new View(_session, token, anchor) : throw new RefusedException(status, function);

    private View Exchange(string function, View view)
    {
        var source = Owned(view);
        Token token = default;
        var status = ((delegate* unmanaged[Cdecl]<void*, Token*, Token*, int>)Export(function))(Runtime, &source, &token);
        // The package zeroed the source, so the object gives up its claim too.
        if (status == 0) view.Forget();
        return Finish(status, function, token);
    }
}
