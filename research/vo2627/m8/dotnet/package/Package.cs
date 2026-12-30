using System.Runtime.InteropServices;
using System.Text;

namespace VoGraph;

/// <summary>
/// One installed package: its schema and its loaded libraries. The libraries
/// are loaded once and never freed. The Lean runtime keeps a thread, and
/// unmapping its code while the process lives can end the process with a
/// signal.
/// </summary>
public sealed unsafe class Package
{
    private readonly Dictionary<string, nint> _handles = new(StringComparer.Ordinal);

    public string Root { get; }
    public Schema Schema { get; }
    /// <summary>The order the two libraries were loaded in.</summary>
    public IReadOnlyList<string> Order { get; }

    /// <param name="root">The installed package, with lib, include and metadata.</param>
    /// <param name="order">Which library loads first: "copies,views" or "views,copies".</param>
    public Package(string root, string order = "copies,views")
    {
        if (!OperatingSystem.IsLinux() || IntPtr.Size != 8)
            throw new PlatformNotSupportedException("This client computes C layouts for 64-bit Linux");
        Order = order.Split(',');
        if (!Order.Order(StringComparer.Ordinal).SequenceEqual(["copies", "views"]))
            throw new ArgumentException("order must name copies and views once each", nameof(order));
        Root = Path.GetFullPath(root);
        Schema = new Schema(Path.Combine(Root, "include"));
        foreach (var name in Order) _handles[name] = NativeLibrary.Load(Path.Combine(Root, "lib", $"libvo_{name}.so"));
    }

    public string Constant(string name) => Schema.Constants[name];

    /// <summary>The address of a C function in one of the two libraries.</summary>
    public nint Export(string library, string symbol) => NativeLibrary.GetExport(_handles[library], symbol);

    /// <summary>The handles of the loaded libraries, for the unload control only.</summary>
    public IReadOnlyDictionary<string, nint> Handles => _handles;

    /// <summary>The address each library reports for the Lean runtime it uses.</summary>
    public (nint Copies, nint Views) RuntimeIdentities() => (
        (nint)((delegate* unmanaged[Cdecl]<void*>)Export("copies", "copy_runtime_identity"))(),
        (nint)((delegate* unmanaged[Cdecl]<void*>)Export("views", "view_runtime_identity"))());

    internal static byte[] CString(string text) => Encoding.ASCII.GetBytes(text + "\0");
}

/// <summary>The copied operations of M4 and the dictionary operations of M5.</summary>
public sealed unsafe class Copies
{
    private readonly Package _package;

    /// <summary>How many copy operations reached the package.</summary>
    public int Calls { get; private set; }

    public Copies(Package package)
    {
        _package = package;
        Open();
    }

    public IReadOnlyCollection<string> Operations => _package.Schema.Operations.Keys;

    /// <summary>
    /// Agree with the package on its identity. The agreement is one switch for
    /// the whole process: an open that the package refuses, from any caller,
    /// closes the copy operations until someone opens them again.
    /// </summary>
    public void Open()
    {
        int status;
        fixed (byte* identity = Package.CString(_package.Constant("PROBE_ID")))
            status = ((delegate* unmanaged[Cdecl]<uint, byte*, int>)_package.Export("copies", "probe_open"))(uint.Parse(_package.Constant("PROBE_ABI").TrimEnd('u')), identity);
        if (status != 0) throw new RefusedException(status, "probe_open");
    }

    public ulong Live => ((delegate* unmanaged[Cdecl]<nuint>)_package.Export("copies", "probe_live"))();

    /// <summary>Fail after this many more allocations. Null turns the failures off.</summary>
    public void FailAfter(ulong? count) =>
        ((delegate* unmanaged[Cdecl]<nuint, void>)_package.Export("copies", "probe_fail_after"))((nuint)(count ?? ulong.MaxValue));

    /// <summary>Call one operation by its C name, for example "nat_chain".</summary>
    public object? Call(string operation, params object?[] arguments)
    {
        ArgumentNullException.ThrowIfNull(operation);
        ArgumentNullException.ThrowIfNull(arguments);
        if (!_package.Schema.Operations.TryGetValue(operation, out var signature))
            throw new ArgumentException($"unknown operation {operation}", nameof(operation));
        if (arguments.Length != signature.Parameters.Count)
            throw new ArgumentException($"{operation} takes {signature.Parameters.Count} arguments, not {arguments.Length}", nameof(arguments));

        using var memory = new Memory(_package.Schema);
        var inputs = stackalloc byte*[2];
        for (var index = 0; index < arguments.Length; index++)
        {
            inputs[index] = memory.Block(_package.Schema.Types[signature.Parameters[index]].Size);
            memory.Write(signature.Parameters[index], arguments[index], inputs[index], $"argument {index}");
        }
        var result = _package.Schema.Types[signature.Result];
        var output = memory.Zeroed(result);
        var initial = new ReadOnlySpan<byte>(output, result.Size).ToArray();
        var function = _package.Export("copies", signature.Symbol);
        var status = arguments.Length == 1
            ? ((delegate* unmanaged[Cdecl]<byte*, byte*, uint>)function)(inputs[0], output)
            : ((delegate* unmanaged[Cdecl]<byte*, byte*, byte*, uint>)function)(inputs[0], inputs[1], output);
        Calls++;
        if (status != 0)
        {
            if (!new ReadOnlySpan<byte>(output, result.Size).SequenceEqual(initial))
                throw new InvalidOperationException($"{operation} wrote its output although it refused");
            throw new RefusedException((int)status, operation);
        }
        try
        {
            return memory.Read(signature.Result, output);
        }
        finally
        {
            Memory.Clear(output);
        }
    }
}
