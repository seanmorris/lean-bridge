using System.Numerics;
using VoGraph;
using static Caller.Make;

namespace Caller;

/// <summary>
/// An installed .NET caller for the 26 copied operations of M4. It repeats
/// the checks of the C, Node, PHP and Ruby callers, then covers what is
/// .NET's own: BigInteger and the integer types, numbers that must not pass
/// for one, UTF-16 strings, and null.
/// </summary>
internal static class CopiesSuite
{
    public static void Run(string root)
    {
        var copies = new Copies(Check.Package(root));
        var used = new HashSet<string>();
        object? Call(string operation, params object?[] arguments)
        {
            used.Add(operation);
            return copies.Call(operation, arguments);
        }
        // After every refusal the next ordinary call must still work and leave nothing live.
        Check.Recover = () =>
        {
            Check.Same(copies.Call("bare", Rec(("item", Check.Rejected + 7))), Rec(("item", Check.Rejected + 7)), "a valid call works after a refusal");
            Check.That(copies.Live == 0, "nothing is live after a refusal");
        };
        // An operation that returns its argument: the same value comes back, twice.
        void Echo(string operation, object? value)
        {
            Check.Same(Call(operation, value), value, $"{operation} returns the value it was given");
            Check.Same(Call(operation, value), value, $"{operation} returns it again");
            Check.That(copies.Live == 0, $"{operation} leaves nothing live");
        }

        // Exact integers. A natural number is a BigInteger on the way out, of any size.
        BigInteger[] numbers =
        [
            0, 1, int.MaxValue, (BigInteger)int.MaxValue + 1, uint.MaxValue, (BigInteger)uint.MaxValue + 1, (BigInteger)1 << 53, long.MaxValue,
            (BigInteger)long.MaxValue + 1, ulong.MaxValue, (BigInteger)ulong.MaxValue + 1, BigInteger.Pow(2, 128), Mersenne521,
            BigInteger.Pow(10, 100), BigInteger.Pow(2, 1280) - 1, BigInteger.Pow(2, 1280),
        ];
        foreach (var number in numbers)
            Check.Same(Call("bare", Rec(("item", number))), Rec(("item", number)), $"bare copies {number.ToString()[..Math.Min(30, number.ToString().Length)]} exactly");
        // Every integer type is accepted, and the result is a BigInteger.
        object[] integers = [(sbyte)7, (byte)7, (short)7, (ushort)7, 7, 7u, 7L, 7UL];
        foreach (var integer in integers)
        {
            var item = ((Dictionary<string, object?>)copies.Call("bare", new Dictionary<string, object?> { ["item"] = integer })!)["item"];
            Check.That(item is BigInteger seven && seven == 7, $"a {integer.GetType().Name} is copied as a BigInteger");
        }
        // What .NET converts to a number elsewhere must not pass for one here.
        object?[] notNumbers =
        [
            -1, long.MinValue, BigInteger.MinusOne, 1.0, 1e3, 0.5, double.NaN, 1.0f, 7m, "7", "", '7', true, false, null, DayOfWeek.Monday,
            new object(), new[] { 7 }, (nint)7, new Half(),
        ];
        foreach (var bad in notNumbers)
        {
            var before = copies.Calls;
            Check.Refused($"bare with {bad?.GetType().Name ?? "null"} {bad}", () => copies.Call("bare", new Dictionary<string, object?> { ["item"] = bad }), -1);
            Check.That(copies.Calls == before + 1, "a number refused in .NET reaches no native call but the recovery");
        }

        // Text. A .NET string is UTF-16. Every well-formed string has a UTF-8 form.
        string[] texts =
        [
            "", "a", "\0", "a\0b", "é", "é", "\U0001F30D", "﻿x", "line\nbreak\r\n", "tab\there",
            string.Concat(Enumerable.Repeat("\U0010FFFF", 3)), new string('x', 65536), "10", "1e3", " padded ",
        ];
        foreach (var text in texts) Echo("standard", Rec(("item", text)));
        // A surrogate without its partner has no UTF-8 form. It is refused, never replaced by U+FFFD.
        foreach (var broken in new[] { "\uD800", "a\uDC00", "\uD83C", "\uDF0D\uD83C" })
            Check.Refused($"standard with a lone surrogate {(int)broken[^1]:X4}", () => copies.Call("standard", Rec(("item", broken))), -1);
        foreach (var bad in new object?[] { 7, 1.5, true, null, 'a', new[] { "a" }, new object(), "a".AsMemory() })
            Check.Refused($"standard with {bad?.GetType().Name ?? "null"}", () => copies.Call("standard", new Dictionary<string, object?> { ["item"] = bad }), -1);

        // Records, aliases and the phantom record.
        foreach (var operation in new[] { "bare", "first", "second", "width3", "width4" })
        {
            Echo(operation, Rec(("item", Mersenne521)));
            Echo(operation, Rec(("item", 0)));
        }
        Echo("nested_box", Rec(("item", Rec(("item", ((BigInteger)1 << 53) + 1)))));
        Echo("phantom", Rec(("count", BigInteger.Pow(2, 64))));
        Check.Same(Call("ordered", P(5, "x\0"), P("y", BigInteger.Pow(2, 64))), P(P(5, "x\0"), P("y", BigInteger.Pow(2, 64))), "ordered returns both pairs in order");
        Check.Same(Call("repeated", Rec(("item", 1)), Rec(("item", 2))), P(Rec(("item", 1)), Rec(("item", 2))), "repeated returns both arguments");
        Check.Same(Call("repeated", Rec(("item", 3)), Rec(("item", 3))), P(Rec(("item", 3)), Rec(("item", 3))), "repeated keeps equal arguments apart");
        Check.Same(Call("swap_aliases", P(Rec(("item", 1)), Rec(("item", 2))), P(Rec(("item", 3)), Rec(("item", 4)))), P(Rec(("item", 3)), Rec(("item", 4))), "swap_aliases returns its second argument");
        // Keys may come in any order. A read-only dictionary is accepted too.
        Check.Same(Call("checked", Rec(("count", 2), ("item", 9))), Rec(("item", 9), ("count", 2)), "a record accepts its keys in any order");
        var sorted = new SortedDictionary<string, object?>(StringComparer.Ordinal) { ["item"] = (BigInteger)9, ["count"] = (BigInteger)2 };
        Check.Same(Call("checked", sorted), Rec(("item", 9), ("count", 2)), "any dictionary type is accepted as a record");

        // Checked records: Lean refuses a zero count at either input.
        Echo("checked", Rec(("item", Mersenne521), ("count", 1)));
        Check.Same(Call("twice", Rec(("item", 1), ("count", 2)), Rec(("item", 3), ("count", 4))), P(Rec(("item", 1), ("count", 2)), Rec(("item", 3), ("count", 4))), "twice returns both records");
        Check.Same(Call("result_only", N(3)), new Some(Rec(("item", 3), ("count", 3))), "result_only builds a record from a positive number");
        Check.Same(Call("result_only", Mersenne521), new Some(Rec(("item", Mersenne521), ("count", Mersenne521))), "result_only copies a large number twice");
        Check.Same(Call("result_only", N(0)), null, "result_only gives none for zero");
        Check.Refused("checked with a zero count", () => copies.Call("checked", Rec(("item", 1), ("count", 0))), 4);
        Check.Refused("twice with a zero count first", () => copies.Call("twice", Rec(("item", 1), ("count", 0)), Rec(("item", 1), ("count", 1))), 4);
        Check.Refused("twice with a zero count second", () => copies.Call("twice", Rec(("item", 1), ("count", 1)), Rec(("item", 1), ("count", 0))), 4);

        // Recursive values.
        var tree = Branch(Leaf(1), Branch(), Branch(Leaf(Mersenne521), Leaf(0)));
        Echo("tree", tree);
        Echo("tree", Leaf(0));
        Echo("box", Rec(("item", tree)));
        Echo("outline", Node(Tip(1), Node(), Node(Tip(BigInteger.Pow(2, 64)))));
        // A List is accepted where an array is. The result is an array.
        Check.Same(Call("tree", Rec(("kind", "children"), ("xs", new List<object?> { Leaf(1), Leaf(2) }))), Branch(Leaf(1), Leaf(2)), "a List is accepted as an array");
        // Plain entries keep their order and may repeat a key, including numeric text.
        Echo("entries", Pairs(P("10", Leaf(1)), P("2", tree), P("10", Leaf(3)), P("", Leaf(4)), P("\0", Leaf(5)), P("010", Leaf(6)), P("1e1", Leaf(7))));
        Echo("entries", Pairs());
        Echo("nested", NestedBranch(P("b", NestedBranch(P("k", Leaf(1)))), P("a", Leaf(2)), P("b", Leaf(3))));
        // An option is null for none and Some for some.
        Dictionary<string, object?> Chain(int links, object item)
        {
            var value = Rec(("item", item), ("tail", null));
            for (var link = 0; link < links; link++) value = Rec(("item", item), ("tail", new Some(value)));
            return value;
        }
        foreach (var links in new[] { 0, 1, 5, 16 })
        {
            Echo("nat_chain", Chain(links, Mersenne521));
            Echo("direct_chain", Chain(links, (BigInteger)links));
            Echo("text_chain", Chain(links, "\U0001F30D\0"));
        }
        Echo("both", Rec(("next", new Some(Rec(("next", new Some(Rec(("next", null)))))))));
        Echo("left", Rec(("value", 7), ("next", new Some(Rec(("next", new Some(Rec(("value", 8), ("next", null)))))))));
        Echo("right", Rec(("next", new Some(Rec(("value", 9), ("next", new Some(Rec(("next", null)))))))));
        Echo("inherited", Rec(("to_parent", Rec(("payload", 1))), ("next", new Some(Rec(("to_parent", Rec(("payload", Mersenne521))), ("next", null))))));

        // Malformed values are refused in .NET, before any native call.
        var malformed = new (string Label, string Operation, object? Value)[]
        {
            ("a record given as a string", "bare", "x"),
            ("a record given as null", "bare", null),
            ("a record given as an anonymous object", "bare", new { item = 1 }),
            ("a record with a missing key", "checked", Rec(("item", 1))),
            ("a record with an extra key", "bare", Rec(("item", 1), ("more", 2))),
            ("a record with a misspelled key", "bare", Rec(("Item", 1))),
            ("a record given as an array", "bare", List(N(1))),
            ("a record with a null number", "bare", Rec(("item", null))),
            ("a variant without a kind", "tree", Rec(("n", 1))),
            ("a variant with an unknown kind", "tree", Rec(("kind", "twig"), ("n", 1))),
            ("a variant with a numeric kind", "tree", Rec(("kind", 0), ("n", 1))),
            ("a variant with a null kind", "tree", Rec(("kind", null), ("n", 1))),
            ("a variant with the other case's key", "tree", Rec(("kind", "leaf"), ("xs", List()))),
            ("a variant with both keys", "tree", Rec(("kind", "leaf"), ("n", 1), ("xs", List()))),
            ("an array given as a dictionary", "tree", Rec(("kind", "children"), ("xs", Rec(("a", Leaf(1)))))),
            ("an array given as a number", "tree", Rec(("kind", "children"), ("xs", 3))),
            ("an array given as null", "tree", Rec(("kind", "children"), ("xs", null))),
            ("an array given as a string", "tree", Rec(("kind", "children"), ("xs", "ab"))),
            ("an array with a null element", "tree", Branch(Leaf(1), null)),
            ("an option given as false", "nat_chain", Rec(("item", 1), ("tail", false))),
            ("an option given as a bare value", "nat_chain", Rec(("item", 1), ("tail", Rec(("item", 1), ("tail", null))))),
            ("an option given as an array", "nat_chain", Rec(("item", 1), ("tail", List()))),
            ("a pair given as an array", "entries", Pairs(List("k", Leaf(1)))),
            ("a pair given as a tuple", "entries", Pairs(("k", Leaf(1)))),
            ("a pair given as a KeyValuePair", "entries", Pairs(new KeyValuePair<string, object?>("k", Leaf(1)))),
            ("a pair given as null", "entries", Pairs(new object?[] { null })),
            ("a numeric key in a pair", "entries", Pairs(P(10, Leaf(1)))),
            ("a null key in a pair", "entries", Pairs(P(null, Leaf(1)))),
            ("a deep malformed leaf", "box", Rec(("item", Branch(Branch(Leaf(-1)))))),
        };
        foreach (var (label, operation, value) in malformed)
        {
            var before = copies.Calls;
            Check.Refused(label, () => copies.Call(operation, value), -1);
            Check.That(copies.Calls == before + 1, $"{label} reaches no native call but the recovery");
        }
        Check.Refused("an unknown operation", () => copies.Call("no_such", N(1)), -1);
        Check.Refused("a null operation name", () => copies.Call(null!, N(1)), -1);
        Check.Refused("too few arguments", () => copies.Call("ordered", P(1, "x")), -1);
        Check.Refused("too many arguments", () => copies.Call("bare", Rec(("item", 1)), Rec(("item", 2))), -1);
        Check.Refused("a null argument list", () => copies.Call("bare", null!), -1);
        // A .NET value can contain itself. It is refused, not followed until the stack overflows.
        var loop = Rec(("item", 1), ("tail", null));
        loop["tail"] = new Some(loop);
        Check.Refused("a value that contains itself", () => copies.Call("nat_chain", loop), -1);

        // The depth limit is the package's, found here by search.
        static object? Path(int steps, Func<object?, object?> step, object? last)
        {
            for (; steps > 0; steps--) last = step(last);
            return last;
        }
        var deep = new (string Operation, Func<int, object?> Build)[]
        {
            ("tree", steps => Path(steps, v => Branch(v), Leaf(7))),
            ("box", steps => Rec(("item", Path(steps, v => Branch(v), Leaf(7))))),
            ("entries", steps => Pairs(P("k", Path(steps, v => Branch(v), Leaf(7))))),
            ("outline", steps => Path(steps, v => Node(v), Tip(7))),
            ("nested", steps => Path(steps, v => NestedBranch(P("k", v)), Leaf(7))),
            ("nat_chain", steps => Chain(steps, (BigInteger)7)),
            ("text_chain", steps => Chain(steps, "k")),
            ("both", steps => Path(steps, v => Rec(("next", new Some(v))), Rec(("next", null)))),
            ("inherited", steps => Path(steps, v => Rec(("to_parent", Rec(("payload", 7))), ("next", new Some(v))), Rec(("to_parent", Rec(("payload", 7))), ("next", null)))),
        };
        var depth = new Dictionary<string, object?>();
        foreach (var (operation, build) in deep)
        {
            bool Accepts(int steps)
            {
                try
                {
                    return Values.Same(copies.Call(operation, build(steps)), build(steps));
                }
                catch (RefusedException)
                {
                    return false;
                }
            }
            var most = Check.Largest(Accepts, 4096);
            depth[operation] = most;
            Check.Refused($"{operation} one step deeper", () => copies.Call(operation, build(most + 1)), 2);
            Check.That(Accepts(most), $"{operation} copies its deepest value after a refusal");
            // Far past the limit the .NET layer stops walking before the package is asked.
            Check.Refused($"{operation} at 5,000 steps", () => copies.Call(operation, build(5000)), -1);
        }

        // Width and size: the lines the C and Node callers found.
        Dictionary<string, object?> Wide(int count) => Rec(("kind", "children"), ("xs", Enumerable.Range(0, count).Select(_ => (object?)Leaf(7)).ToArray()));
        Check.That(((object?[])((Dictionary<string, object?>)Call("tree", Wide(65535))!)["xs"]!).Length == 65535, "tree copies 65,535 leaves");
        Check.Refused("tree with 65,536 leaves", () => copies.Call("tree", Wide(65536)), 2);
        Check.That(((string)((Dictionary<string, object?>)Call("standard", Rec(("item", new string('x', 8388536))))!)["item"]!).Length == 8388536, "standard copies a text of 8,388,536 bytes");
        Check.Refused("a text one byte longer", () => copies.Call("standard", Rec(("item", new string('x', 8388537)))), 2);

        // A failed allocation leaves nothing behind.
        var small = Branch(Leaf(1), Leaf(Mersenne521));
        var requests = 0;
        for (; ; requests++)
        {
            Check.That(requests < 64, "the allocation sweep ends");
            copies.FailAfter((ulong)requests);
            try
            {
                var result = copies.Call("tree", small);
                copies.FailAfter(null);
                Check.Same(result, small, "the tree is copied once no allocation fails");
                break;
            }
            catch (RefusedException refusal)
            {
                copies.FailAfter(null);
                Check.That(refusal.Status == 3, "a failed allocation is reported as one");
                Check.That(copies.Live == 0, "a failed allocation leaves nothing live");
                Check.CountRefusal("native");
                Check.Recover();
            }
        }

        Check.That(used.Order().SequenceEqual(copies.Operations.Take(26).Order()), "all 26 copy operations were called");
        Check.That(copies.Live == 0, "nothing is live at the end");
        Check.Report("copies", new() { ["operations"] = used.Count, ["depth"] = depth, ["allocations"] = requests, ["live"] = copies.Live });
    }

    // A type that converts itself to an integer. The client must not ask it to.
    private readonly struct Half
    {
        public static implicit operator int(Half _) => 7;
    }
}
