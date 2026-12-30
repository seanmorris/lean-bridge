using System.Collections;
using System.Numerics;
using System.Text;

namespace VoGraph;

/// <summary>A present option. An absent option is null.</summary>
public sealed record Some(object? Value);

/// <summary>A pair of two values.</summary>
public sealed record Pair(object? First, object? Second);

/// <summary>The package refused a call. Status is its status code.</summary>
public sealed class RefusedException(int status, string operation)
    : Exception($"{operation} was refused with status {status}")
{
    public int Status { get; } = status;
    public string Operation { get; } = operation;
}

/// <summary>A context was used from another thread than the one that opened it.</summary>
public sealed class IsolationException(string message) : InvalidOperationException(message);

/// <summary>
/// Values cross the boundary as plain objects:
/// a natural number is a BigInteger, text is a string, an array is an
/// object array, an option is null or Some, a pair is a Pair, and a record
/// or variant is a dictionary from field name to value. A variant carries
/// its case under the key "kind".
/// </summary>
public static class Values
{
    /// <summary>Whether two values are the same, compared by structure.</summary>
    public static bool Same(object? left, object? right)
    {
        switch (left, right)
        {
            case (null, null): return true;
            case (null, _) or (_, null): return false;
            case (BigInteger a, BigInteger b): return a == b;
            case (string a, string b): return string.Equals(a, b, StringComparison.Ordinal);
            case (Some a, Some b): return Same(a.Value, b.Value);
            case (Pair a, Pair b): return Same(a.First, b.First) && Same(a.Second, b.Second);
            case (IDictionary<string, object?> a, IDictionary<string, object?> b):
                return a.Count == b.Count && a.All(entry => b.TryGetValue(entry.Key, out var other) && Same(entry.Value, other));
            case (IList a, IList b):
                if (a.Count != b.Count) return false;
                for (var index = 0; index < a.Count; index++)
                    if (!Same(a[index], b[index])) return false;
                return true;
            default: return false;
        }
    }

    /// <summary>
    /// The package's canonical key order: by Unicode scalar value. Neither
    /// the default string comparison, which follows a culture, nor ordinal
    /// comparison, which compares UTF-16 code units, gives this order.
    /// </summary>
    public static IComparer<string> ScalarOrder { get; } = Comparer<string>.Create((left, right) =>
    {
        var (a, b) = (left.EnumerateRunes().GetEnumerator(), right.EnumerateRunes().GetEnumerator());
        while (true)
        {
            var (more, other) = (a.MoveNext(), b.MoveNext());
            if (!more || !other) return more.CompareTo(other);
            if (a.Current != b.Current) return a.Current.Value.CompareTo(b.Current.Value);
        }
    });

    /// <summary>A short description of a value, for messages.</summary>
    public static string Describe(object? value, int limit = 160)
    {
        var text = new StringBuilder();
        Write(text, value, limit);
        return text.Length > limit ? text.ToString(0, limit) + "…" : text.ToString();
    }

    private static void Write(StringBuilder text, object? value, int limit)
    {
        if (text.Length > limit) return;
        switch (value)
        {
            case null: text.Append("null"); break;
            case BigInteger number: text.Append(number); break;
            case string s: text.Append('"').Append(s).Append('"'); break;
            case Some some: text.Append("Some("); Write(text, some.Value, limit); text.Append(')'); break;
            case Pair pair: text.Append('('); Write(text, pair.First, limit); text.Append(", "); Write(text, pair.Second, limit); text.Append(')'); break;
            case IDictionary<string, object?> record:
                text.Append('{');
                foreach (var entry in record) { text.Append(entry.Key).Append(": "); Write(text, entry.Value, limit); text.Append(", "); }
                text.Append('}');
                break;
            case IList list:
                text.Append('[');
                foreach (var item in list) { Write(text, item, limit); text.Append(", "); }
                text.Append(']');
                break;
            default: text.Append(value.GetType().Name).Append(' ').Append(value); break;
        }
    }
}
