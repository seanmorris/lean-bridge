using System.Numerics;
using System.Text.Json;
using VoGraph;

namespace Caller;

/// <summary>
/// Shared counting for the .NET callers. A failed check ends the run with
/// status 1 and names its label. A refusal is counted only when the call
/// really threw one of the expected kinds.
/// </summary>
internal static class Check
{
    public static int Checks { get; private set; }
    public static int Rejected { get; private set; }
    public static Dictionary<string, int> Layers { get; } = new() { ["dotnet"] = 0, ["native"] = 0 };
    /// <summary>Runs after every refusal: a valid call that must still work.</summary>
    public static Action? Recover { get; set; }

    public static string Order => Environment.GetEnvironmentVariable("VO_ORDER") ?? "copies,views";

    public static Package Package(string root) => new(root, Order);

    public static void That(bool passed, string label)
    {
        if (!passed)
        {
            Console.Error.WriteLine($"check {Checks + 1} failed: {label}");
            Environment.Exit(1);
        }
        Checks++;
    }

    public static void Same(object? actual, object? expected, string label) =>
        That(Values.Same(Lift(actual), Lift(expected)), $"{label}: got {Values.Describe(Lift(actual), 300)}");

    /// <summary>
    /// The attempt must throw. A status names what the package must answer,
    /// -1 means the client must refuse before any native call, and null
    /// accepts a refusal from either layer.
    /// </summary>
    public static int? Refused(string label, Action attempt, int? status = null)
    {
        int? seen = null;
        try
        {
            attempt();
            That(false, $"{label} was accepted");
        }
        catch (RefusedException refusal)
        {
            seen = refusal.Status;
            That(status is null || status == seen, $"{label} gave status {seen}");
            Layers["native"]++;
        }
        catch (Exception error) when (error is ArgumentException or IsolationException)
        {
            That(status is null or -1, $"{label} was refused in .NET: {error.Message}");
            Layers["dotnet"]++;
        }
        Checks++;
        Rejected++;
        Recover?.Invoke();
        return seen;
    }

    /// <summary>Count a refusal that the caller observed by other means.</summary>
    public static void CountRefusal(string layer)
    {
        Rejected++;
        Layers[layer]++;
    }

    /// <summary>The largest size a predicate accepts, found without assuming where the line is.</summary>
    public static int Largest(Func<int, bool> accepts, int cap)
    {
        That(accepts(0), "the smallest value is accepted");
        int low = 0, high = 1;
        while (high <= cap && accepts(high)) (low, high) = (high, high * 2);
        That(high <= cap, "a refusal exists below the search cap");
        while (high - low > 1)
        {
            var middle = (low + high) / 2;
            if (accepts(middle)) low = middle; else high = middle;
        }
        return low;
    }

    public static void Report(string suite, Dictionary<string, object?>? more = null)
    {
        var report = new Dictionary<string, object?>
        {
            ["host"] = "dotnet-pinvoke", ["suite"] = suite, ["dotnet"] = Environment.Version.ToString(), ["order"] = Order,
            ["checks"] = Checks, ["rejected"] = Rejected, ["refusedBy"] = Layers,
        };
        foreach (var entry in more ?? []) report[entry.Key] = entry.Value;
        Console.WriteLine(JsonSerializer.Serialize(report));
    }

    // Integers written in a test stand for natural numbers.
    private static object? Lift(object? value) => value switch
    {
        int n => (BigInteger)n,
        long n => (BigInteger)n,
        _ => value,
    };
}

/// <summary>Short ways to write the values of the fixture.</summary>
internal static class Make
{
    public static readonly BigInteger Mersenne521 = BigInteger.Pow(2, 521) - 1;

    public static BigInteger N(long value) => value;

    public static Dictionary<string, object?> Rec(params (string Name, object? Value)[] fields)
    {
        var record = new Dictionary<string, object?>(StringComparer.Ordinal);
        foreach (var (name, value) in fields) record[name] = value is int n ? (BigInteger)n : value is long m ? (BigInteger)m : value;
        return record;
    }

    public static object?[] List(params object?[] items) => items;
    public static Dictionary<string, object?> Leaf(BigInteger n) => Rec(("kind", "leaf"), ("n", n));
    public static Dictionary<string, object?> Branch(params object?[] trees) => Rec(("kind", "children"), ("xs", trees));
    public static Dictionary<string, object?> Tip(BigInteger n) => Rec(("kind", "tip"), ("n", n));
    public static Dictionary<string, object?> Node(params object?[] items) => Rec(("kind", "node"), ("children", Rec(("items", items))));
    public static Dictionary<string, object?> NestedBranch(params object?[] pairs) => Rec(("kind", "branch"), ("children", Rec(("pairs", pairs))));
    public static Dictionary<string, object?> Pairs(params object?[] pairs) => Rec(("pairs", pairs));
    public static Pair P(object? first, object? second) => new(first is int n ? (BigInteger)n : first, second is int m ? (BigInteger)m : second);
}
