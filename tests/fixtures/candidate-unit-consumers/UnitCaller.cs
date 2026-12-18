using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using LeanBridge.Callables;

static class UnitCaller
{
    static int seen;
    static void Observe(Unit value)
    {
        if (!EqualityComparer<Unit>.Default.Equals(value, default))
            throw new InvalidOperationException("callback argument is not Unit");
        seen++;
    }
    public static void Main()
    {
        Api.CallUnit(default, Observe);
        Api.TwiceUnit(default, Observe);
        if (seen != 3) throw new InvalidOperationException("wrong invocation count");
        var marker = new ApplicationException("unit callback");
        try {
            Api.CallUnit(default, value => { Observe(value); throw marker; });
            throw new InvalidOperationException("callback failure was lost");
        } catch (ApplicationException e) when (ReferenceEquals(e, marker)) { }
        try {
            Api.CallUnit(default, null!);
            throw new InvalidOperationException("null callback was accepted");
        } catch (ArgumentNullException) { }
        Api.CallUnit(default, Observe);
        if (seen != 5) throw new InvalidOperationException("failed to recover");
        Console.WriteLine("dotnet: Unit x5; same exception; null callback rejected; recovered");

        // Observe what the package loaded. Do not help the loader find those libraries.
        var root = AppContext.BaseDirectory;
        using var process = Process.GetCurrentProcess();
        foreach (string path in process.Modules.Cast<ProcessModule>()
                     .Select(m => m.FileName).Distinct().OrderBy(p => p, StringComparer.Ordinal))
        {
            if (!path.StartsWith(root, StringComparison.Ordinal) || !path.EndsWith(".so", StringComparison.Ordinal)) continue;
            using var file = File.OpenRead(path);
            Console.WriteLine(Convert.ToHexString(SHA256.HashData(file)).ToLowerInvariant() + "  " + Path.GetRelativePath(root, path));
        }
    }
}
