using System.Numerics;
using VoGraph;
using static Caller.Make;

namespace Caller;

/// <summary>
/// An installed .NET caller for the dictionary operations of M5.
/// hash_trees, entry_trees and nested_trees take pairs with unique keys and
/// return them in canonical order, by Unicode scalar value. entries and
/// nested keep order and repeated keys. bad_entries and bad_nested produce a
/// duplicate inside Lean and must be refused on the way out. The second
/// half is about .NET's own collections and string comparisons.
/// </summary>
internal static class DictionariesSuite
{
    public static void Run(string root)
    {
        var copies = new Copies(Check.Package(root));
        Check.Recover = () =>
        {
            Check.Same(copies.Call("hash_trees", Pairs()), Pairs(), "a valid call works after a refusal");
            Check.That(copies.Live == 0, "nothing is live after a refusal");
        };
        // Keys that PHP, JavaScript or a careless host would confuse.
        string[] keys =
        [
            "", "\0", "0", "00", "007", "10", "2", "-0", "-1", "1e3", "1.0", " 1", "9223372036854775807",
            "9223372036854775808", "__proto__", "constructor", "é", "é", "", "\U00010000", "true", "null",
        ];
        var canonical = keys.Order(Values.ScalarOrder).ToArray();
        Check.That(keys.Distinct(StringComparer.Ordinal).Count() == keys.Length, "the test keys are distinct");
        Check.That(!canonical.SequenceEqual(keys), "the test keys are not given in canonical order");
        Check.That(Array.IndexOf(canonical, "") < Array.IndexOf(canonical, "\U00010000"), "U+E000 sorts before U+10000, as scalar order requires");
        var big = BigInteger.Pow(2, 64);
        object?[] PairsOf(IEnumerable<string> order) => order.Select(key => (object?)P(key, Branch(Leaf(System.Text.Encoding.UTF8.GetByteCount(key)), Leaf(big)))).ToArray();
        var expected = Pairs(PairsOf(canonical));

        foreach (var operation in new[] { "hash_trees", "entry_trees" })
        {
            // Any input order gives the canonical order, with each value still under its key.
            foreach (var order in new[] { keys, keys.Reverse().ToArray(), canonical, keys.Skip(7).Concat(keys.Take(7)).ToArray() })
                Check.Same(copies.Call(operation, Pairs(PairsOf(order))), expected, $"{operation} returns canonical order");
            Check.Same(copies.Call(operation, Pairs()), Pairs(), $"{operation} copies an empty dictionary");
            Check.Same(copies.Call(operation, Pairs(P("only", Leaf(1)))), Pairs(P("only", Leaf(1))), $"{operation} copies one pair");
            Check.That(copies.Live == 0, $"{operation} leaves nothing live");
            // A repeated key is refused by Lean. Keys that only look alike are different keys.
            foreach (var repeated in new[] { new[] { "a", "a" }, ["10", "2", "10"], ["", ""], ["\0", "\0"], ["é", "x", "é"] })
                Check.Refused($"{operation} with a repeated key", () => copies.Call(operation, Pairs(PairsOf(repeated))), 4);
            foreach (var distinct in new[] { new[] { "10", "010" }, ["1", "1.0"], ["é", "é"], ["a", "A"], ["0", "-0"] })
            {
                var result = (Dictionary<string, object?>)copies.Call(operation, Pairs(PairsOf(distinct)))!;
                Check.That(((object?[])result["pairs"]!).Length == 2, $"{operation} keeps keys that only look alike");
            }
            // A key is a string. .NET refuses anything else before Lean is asked.
            foreach (var bad in new object?[] { 10, 1.5, true, null, 'k', new[] { "k" } })
                Check.Refused($"{operation} with a key of type {bad?.GetType().Name ?? "null"}", () => copies.Call(operation, Pairs(new Pair(bad, Leaf(1)))), -1);
            Check.Refused($"{operation} with a lone surrogate in a key", () => copies.Call(operation, Pairs(P("\uD800", Leaf(1)))), -1);
            // An allocation failure during the copy leaves nothing behind.
            copies.FailAfter(1);
            Check.Refused($"{operation} with a failed allocation", () =>
            {
                try
                {
                    copies.Call(operation, Pairs(PairsOf(keys)));
                }
                finally
                {
                    copies.FailAfter(null);
                }
            }, 3);
        }

        // The unselected copy keeps what it was given, repeated keys and all.
        var plain = Pairs(PairsOf(["10", "2", "10", "", "2"]));
        Check.Same(copies.Call("entries", plain), plain, "entries keeps order and repeated keys");

        // Nested dictionaries are canonical at every branch.
        Dictionary<string, object?> Inner(IEnumerable<string> order) => NestedBranch(order.Select(key => (object?)P(key, Leaf(System.Text.Encoding.UTF8.GetByteCount(key)))).ToArray());
        var nested = NestedBranch(P("b", Inner(["2", "10", ""])), P("a", Leaf(big)), P("c", Inner(keys.Reverse())));
        var nestedExpected = NestedBranch(P("a", Leaf(big)), P("b", Inner(["", "10", "2"])), P("c", Inner(canonical)));
        Check.Same(copies.Call("nested_trees", nested), nestedExpected, "nested_trees returns canonical order at every branch");
        Check.Same(copies.Call("nested", nested), nested, "nested keeps the order it was given");
        Check.Same(copies.Call("nested_trees", Leaf(7)), Leaf(7), "nested_trees copies a leaf");
        Check.Refused("nested_trees with a repeated key at the root", () => copies.Call("nested_trees", NestedBranch(P("a", Leaf(1)), P("a", Leaf(2)))), 4);
        Check.Refused("nested_trees with a repeated key in a branch", () => copies.Call("nested_trees", NestedBranch(P("a", Inner(["k", "k"])))), 4);
        Check.Same(copies.Call("nested", NestedBranch(P("a", Inner(["k", "k"])))), NestedBranch(P("a", Inner(["k", "k"]))), "nested accepts the same repeated key");
        // Lean builds these two results with a duplicate. The package must not hand them out.
        Check.Refused("bad_entries", () => copies.Call("bad_entries", Pairs(PairsOf(["a", "b"]))), 4);
        Check.Refused("bad_nested", () => copies.Call("bad_nested", nested), 4);

        // What .NET does with these keys.
        var result2 = ((object?[])((Dictionary<string, object?>)copies.Call("entry_trees", Pairs(PairsOf(keys)))!)["pairs"]!).Cast<Pair>().ToArray();
        var returned = result2.Select(pair => (string)pair.First!).ToArray();
        Check.That(returned.SequenceEqual(canonical), "the keys come back as strings in canonical order");
        // A Dictionary compares keys by their UTF-16 code units, so all 22 stay apart.
        var map = result2.ToDictionary(pair => (string)pair.First!, pair => pair.Second);
        Check.That(map.Count == keys.Length && map.ContainsKey("10") && map.ContainsKey("é") && map.ContainsKey("é"), "a Dictionary keeps all 22 keys apart");
        // Ordinal comparison follows UTF-16 code units. It puts U+10000 before U+E000, which is not the canonical order.
        var ordinal = keys.Order(StringComparer.Ordinal).ToArray();
        Check.That(!ordinal.SequenceEqual(canonical), "ordinal sorting does not give the canonical order");
        Check.That(Array.IndexOf(ordinal, "\U00010000") < Array.IndexOf(ordinal, ""), "it puts U+10000 before U+E000");
        Check.That(new SortedDictionary<string, object?>(map, Values.ScalarOrder).Keys.SequenceEqual(canonical), "sorting by scalar value gives the canonical order");
        // A Dictionary holds a key once, and it says so: plain pairs with a repeated key do not fit.
        var repeatedPairs = ((object?[])((Dictionary<string, object?>)copies.Call("entries", plain)!)["pairs"]!).Cast<Pair>().ToArray();
        var collision = false;
        try
        {
            _ = repeatedPairs.ToDictionary(pair => (string)pair.First!, pair => pair.Second);
        }
        catch (ArgumentException)
        {
            collision = true;
        }
        Check.That(repeatedPairs.Length == 5 && collision, "a Dictionary refuses plain pairs with a repeated key");
        // A comparer that ignores case merges keys the package keeps apart.
        var folded = new Dictionary<string, object?>(StringComparer.OrdinalIgnoreCase) { ["a"] = 1 };
        Check.That(folded.ContainsKey("A"), "a case-insensitive Dictionary treats a and A as one key");
        // Pairs rebuilt from the Dictionary round-trip exactly, in any order.
        Check.Same(copies.Call("entry_trees", Pairs(map.Select(entry => (object?)P(entry.Key, entry.Value)).ToArray())), expected, "pairs rebuilt from a Dictionary round-trip exactly");
        Check.Same(copies.Call("entry_trees", Pairs(map.Reverse().Select(entry => (object?)P(entry.Key, entry.Value)).ToArray())), expected, "in any order");
        // A Dictionary is not a dictionary argument. The client takes pairs only.
        Check.Refused("a Dictionary given where pairs are expected", () => copies.Call("entry_trees", Rec(("pairs", map))), -1);

        Check.That(copies.Live == 0, "nothing is live at the end");
        Check.Report("dictionaries", new() { ["keys"] = keys.Length, ["live"] = copies.Live });
    }
}
