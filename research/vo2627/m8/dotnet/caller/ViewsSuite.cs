using System.Numerics;
using VoGraph;
using static Caller.Make;

namespace Caller;

/// <summary>
/// An installed .NET caller for the live Views of M6. It follows the stated
/// rules of the View interface: a closed token is zeroed and a kept copy is
/// stale, children borrow from their anchor, a retained child owns itself,
/// a visit pins its view, pass-back needs the exact site, an edit makes a
/// new root, and a refusal changes nothing.
/// </summary>
internal static class ViewsSuite
{
    public static void Run(string root)
    {
        var package = Check.Package(root);
        var views = new Views(package);
        var big = BigInteger.Pow(2, 129) + 1;
        var checkedRecord = Rec(("item", big), ("count", 5));
        var deep = Branch(Leaf(big));
        var tree = Branch(Leaf(3), Leaf(5), deep);
        var other = Leaf(13);
        var flat = Pairs(P("b", Leaf(3)), P("a", tree), P("b", Leaf(5)));
        var dict = Pairs(P("", Leaf(5)), P("a", tree), P("b", Leaf(3)));
        var dictPairs = (object?[])dict["pairs"]!;
        var nested = NestedBranch(P("a", NestedBranch(P("k", Leaf(big)))), P("b", Leaf(7)));
        var nestedOther = Leaf(11);
        var fixture = new Dictionary<uint, (string Shape, object Value)>
        {
            [Views.Checked] = ("checked", checkedRecord), [Views.Tree] = ("tree", tree), [Views.Entries] = ("entries", flat),
            [Views.Nested] = ("nested", nested), [Views.EntryTrees] = ("entries", dict), [Views.HashTrees] = ("entries", dict),
            [Views.NestedTrees] = ("nested", nested),
        };
        var sites = fixture.Keys.ToArray();
        View RootAt(uint site) => views.Root(site, fixture[site].Value);
        void Is(View view, string shape, object? expected, string label) => Check.Same(views.Snapshot(view, shape), expected, label);
        (ulong, ulong) Held() => (views.Counts().Owners, views.Counts().Live);
        // A copy of a view with one bit of its token changed.
        View Forge(View view, int word, int bit)
        {
            var token = view.Token;
            switch (word)
            {
                case 0: token.Runtime ^= 1UL << bit; break;
                case 1: token.Slot ^= 1UL << bit; break;
                case 2: token.Generation ^= 1UL << bit; break;
                default: token.Seal ^= 1UL << bit; break;
            }
            return view.Copy(token);
        }
        // After a refusal an ordinary sequence must still work and leave nothing behind.
        Check.Recover = () =>
        {
            var before = Held();
            var view = views.Root(Views.Checked, checkedRecord);
            Check.Same(views.Snapshot(view, "checked"), checkedRecord, "a valid sequence works after a refusal");
            view.Close();
            Check.That(Held() == before, "a valid sequence leaves nothing behind");
        };
        Check.That(Held() == (0, 0), "a new context holds nothing");

        // Tokens: a closed token is zeroed and closes again. A copy kept from before is stale.
        var rootView = views.Root(Views.Tree, tree);
        Check.That(Held() == (1, 1), "a root is one owner in one slot");
        Is(rootView, "tree", tree, "a snapshot is the value");
        var kept = rootView.Copy();
        rootView.Close();
        Check.That(!rootView.IsOpen, "closing zeroes the token");
        rootView.Close();
        Check.That(Held() == (0, 0), "a closed root is gone");
        Check.Refused("closing a stale copy", () => kept.Close(), Views.Stale);
        Check.That(kept.IsOpen, "a refused close leaves its token alone");
        Check.Refused("a snapshot through a stale copy", () => views.Snapshot(kept, "tree"), Views.Stale);
        Check.Refused("retaining a stale copy", () => views.Retain(kept), Views.Stale);
        Check.Refused("a child of a stale copy", () => views.Child(kept, 0), Views.Stale);
        Check.Refused("passing a stale copy", () => views.Pass(Views.Tree, kept), Views.Stale);
        var again = views.Root(Views.Tree, other);
        Check.Refused("a stale copy after the slot is reused", () => views.Snapshot(kept, "tree"), Views.Stale);
        Is(again, "tree", other, "the new owner is unaffected");
        again.Close();
        kept.Forget();

        // Children borrow from their anchor and expire with it. A retained child owns itself.
        rootView = views.Root(Views.Tree, tree);
        var first = views.Child(rootView, 0);
        var third = views.Child(rootView, 2);
        var inner = views.Child(third, 0);
        Check.That(Held() == (1, 4), "borrowed children take slots and own nothing");
        Is(first, "tree", Leaf(3), "the first child");
        Is(third, "tree", deep, "the third child");
        Is(inner, "tree", Leaf(big), "a child of a child");
        Check.Refused("a child past the end", () => views.Child(rootView, 3));
        Check.Refused("a child of a leaf", () => views.Child(first, 0));
        var retained = views.Retain(third);
        Check.That(Held() == (2, 5), "a retained child is a second owner");
        rootView.Close();
        foreach (var borrowed in new[] { first, third, inner })
        {
            Check.Refused("a borrow after its anchor closed", () => views.Snapshot(borrowed, "tree"), Views.Stale);
            borrowed.Forget();
        }
        Check.That(Held() == (1, 1), "closing the anchor freed its borrows");
        Is(retained, "tree", deep, "the retained child still works");
        var under = views.Child(retained, 0);
        Check.That(Held().Item2 == 2, "a borrow from the retained owner");
        under.Close();
        Check.That(Held() == (1, 1), "a borrow can be closed on its own");
        retained.Close();

        // A visited view is pinned while its block runs.
        rootView = views.Root(Views.Tree, tree);
        var calls = 0;
        var innerCalls = 0;
        var busy = new List<int>();
        object? seen = null;
        var value = views.Visit(rootView, () =>
        {
            calls++;
            busy.Add(views.Destroy());
            views.Visit(rootView, () =>
            {
                innerCalls++;
                busy.Add(views.Destroy());
            });
            seen = views.Snapshot(rootView, "tree");
            rootView.Close();
            return "finished";
        });
        Check.That(value == "finished", "visit returns the value of its block");
        Check.That(calls == 1 && innerCalls == 1, "each block ran once");
        Check.That(busy.SequenceEqual([Views.Busy, Views.Busy]), "the context cannot be destroyed from inside a block");
        Check.CountRefusal("native");
        Check.CountRefusal("native");
        Check.Same(seen, tree, "the pinned view can be read inside its block");
        Check.That(!rootView.IsOpen && views.IsOpen, "closing the visited view inside its block is allowed");
        Check.That(Held() == (0, 0), "the visited view is gone after the block");
        // Whatever the block throws comes out of visit once the package has unpinned the view.
        rootView = views.Root(Views.Tree, tree);
        foreach (var error in new Exception[] { new InvalidOperationException("caller error"), new ArgumentException("caller argument"), new OperationCanceledException("cancelled by the caller") })
        {
            Exception? thrown = null;
            try
            {
                views.Visit(rootView, () => throw error);
            }
            catch (Exception caught)
            {
                thrown = caught;
            }
            Check.That(ReferenceEquals(thrown, error), "the block's own exception comes out of visit");
            Check.That(thrown!.StackTrace!.Contains("ViewsSuite"), "with the stack trace of where it was thrown");
            Is(rootView, "tree", tree, "the view is readable after a throwing block");
        }
        rootView.Close();
        Check.That(Held() == (0, 0), "no block left anything pinned or open");
        var ran = 0;
        var gone = views.Root(Views.Tree, other);
        var copy = gone.Copy();
        gone.Close();
        Check.Refused("visiting a stale copy", () => views.Visit(copy, () => ran++), Views.Stale);
        Check.That(ran == 0, "a refused visit never calls its block");
        copy.Forget();

        // Passing back needs the exact site and makes a new owner without a snapshot.
        foreach (var site in sites)
        {
            var (shape, expected) = fixture[site];
            var source = RootAt(site);
            foreach (var wrong in new uint[] { 0 }.Concat(sites).Append(8u))
            {
                if (wrong == site) continue;
                Check.Refused($"passing site {site} as {wrong}", () => views.Pass(wrong, source));
            }
            var before = views.Counts();
            var passed = views.Pass(site, source);
            var after = views.Counts();
            Check.That((after.Owners, after.Passes, after.Snapshots) == (before.Owners + 1, before.Passes + 1, before.Snapshots), $"passing site {site} makes an owner and no snapshot");
            source.Close();
            Is(passed, shape, expected, $"the passed owner of site {site} outlives its source");
            passed.Close();
        }
        var pairsView = RootAt(Views.Entries);
        var child = views.Child(pairsView, 1);
        Check.Refused("passing a child of plain pairs as pairs", () => views.Pass(Views.Entries, child));
        var passedChild = views.Pass(Views.Tree, child);
        pairsView.Close();
        child.Forget();
        Is(passedChild, "tree", tree, "a child of plain pairs is a tree");
        passedChild.Close();
        // A root function is told its site, and serves only its own.
        foreach (var site in sites)
        {
            if (site is not (Views.Entries or Views.EntryTrees or Views.HashTrees))
                Check.Refused($"vo_entries at site {site}", () => views.RootAt("vo_entries", site, dict));
            if (site is not (Views.Nested or Views.NestedTrees))
                Check.Refused($"vo_nested at site {site}", () => views.RootAt("vo_nested", site, nested));
        }
        Check.Refused("an unknown site", () => views.Root(9, tree), -1);
        Check.That(Held() == (0, 0), "nothing is left after passing");

        // Edits make a new root. The view edited and the view a part came from stay as they were.
        rootView = RootAt(Views.Checked);
        var edited = views.ReplaceFields(rootView, Rec(("item", 7), ("count", 11)));
        Is(edited, "checked", Rec(("item", 7), ("count", 11)), "replaced fields");
        Is(rootView, "checked", checkedRecord, "the original checked record");
        Check.Refused("a zero count at the root", () => views.Root(Views.Checked, Rec(("item", 7), ("count", 0))), Views.Rejected);
        Check.Refused("a zero count in an edit", () => views.ReplaceFields(rootView, Rec(("item", 7), ("count", 0))), Views.Rejected);
        Check.Refused("a child of a checked record", () => views.Child(rootView, 0));
        Check.Refused("a tree snapshot of a checked record", () => views.Snapshot(rootView, "tree"));
        rootView.Close();
        edited.Close();

        rootView = RootAt(Views.Tree);
        var part = views.Root(Views.Tree, other);
        edited = views.ReplaceElement(rootView, 1, part);
        var swapped = views.ReplaceVariant(rootView, part);
        Is(edited, "tree", Branch(Leaf(3), other, deep), "a replaced element");
        Is(swapped, "tree", other, "a replaced variant");
        Is(rootView, "tree", tree, "the original tree");
        Is(part, "tree", other, "the part that was passed in");
        Check.Refused("replacing an element past the end", () => views.ReplaceElement(rootView, 3, part));
        Check.Refused("replacing an element of a leaf", () => views.ReplaceElement(part, 0, rootView));
        Check.Refused("looking up a key in a tree", () => views.Lookup(rootView, "a"));
        Check.Refused("an entries snapshot of a tree", () => views.Snapshot(rootView, "entries"));
        rootView.Close();
        part.Close();
        Is(edited, "tree", Branch(Leaf(3), other, deep), "the edited root outlives both sources");
        edited.Close();
        swapped.Close();

        rootView = RootAt(Views.Entries);
        part = views.Root(Views.Tree, other);
        edited = views.ReplaceElement(rootView, 2, part);
        Is(edited, "entries", Pairs(P("b", Leaf(3)), P("a", tree), P("b", other)), "a replaced pair keeps its key, the order and the repeated key");
        Is(rootView, "entries", flat, "the original pairs");
        Check.Refused("lookup on plain pairs", () => views.Lookup(rootView, "a"));
        Check.Refused("insert on plain pairs", () => views.Insert(rootView, "c", part));
        Check.Refused("remove on plain pairs", () => views.Remove(rootView, "a"));
        rootView.Close();
        edited.Close();

        rootView = RootAt(Views.Nested);
        var nestedPart = views.Root(Views.Nested, nestedOther);
        edited = views.ReplaceElement(rootView, 0, nestedPart);
        Is(edited, "nested", NestedBranch(P("a", nestedOther), P("b", Leaf(7))), "a replaced nested pair");
        Is(rootView, "nested", nested, "the original nested value");
        Check.Refused("a tree as a nested part", () => views.ReplaceElement(rootView, 0, part));
        rootView.Close();
        edited.Close();
        nestedPart.Close();

        // Dictionaries: unique keys in canonical order, lookup, insert of an absent key, removal of a present one.
        foreach (var site in new[] { Views.EntryTrees, Views.HashTrees })
        {
            var dictionary = views.Root(site, Pairs(dictPairs.Reverse().ToArray()));
            Is(dictionary, "entries", dict, $"site {site} is in canonical order");
            Check.Refused($"site {site} with a repeated key", () => views.Root(site, Pairs(P("a", other), P("a", other))), Views.Rejected);
            var found = views.Lookup(dictionary, "a");
            Is(found, "tree", tree, "a looked-up value");
            Check.Refused("looking up an absent key", () => views.Lookup(dictionary, "absent"), Views.Missing);
            var grown = views.Insert(dictionary, "c", part);
            Is(grown, "entries", Pairs(dictPairs.Append(P("c", other)).ToArray()), "an inserted key");
            Check.Refused("inserting a present key", () => views.Insert(dictionary, "a", part));
            var less = views.Remove(dictionary, "a");
            Is(less, "entries", Pairs(dictPairs[0], dictPairs[2]), "a removed key");
            Check.Refused("removing an absent key", () => views.Remove(dictionary, "absent"), Views.Missing);
            Is(dictionary, "entries", dict, "the original dictionary");
            // Numeric text is text. A key is never converted.
            var numeric = views.Root(site, Pairs(P("10", Leaf(1)), P("010", Leaf(2)), P("2", Leaf(3))));
            Is(numeric, "entries", Pairs(P("010", Leaf(2)), P("10", Leaf(1)), P("2", Leaf(3))), "numeric keys are ordered as text");
            var ten = views.Lookup(numeric, "10");
            Is(ten, "tree", Leaf(1), "the key \"10\"");
            Check.Refused("the key \" 10\"", () => views.Lookup(numeric, " 10"), Views.Missing);
            // The compiler refuses a key that is not a string and an index that is not an integer. What is left for run time:
            Check.Refused("a null key", () => views.Lookup(numeric, null!), -1);
            Check.Refused("inserting under a null key", () => views.Insert(numeric, null!, part), -1);
            Check.Refused("a key with a lone surrogate", () => views.Lookup(numeric, "\uDC00"), -1);
            Check.Refused("a negative index", () => views.Child(numeric, -1), -1);
            Check.Refused("an index past 32 bits", () => views.Child(numeric, 1L << 32), -1);
            Check.Refused("a null view", () => views.Child(null!, 0), -1);
            Check.Refused("a null part", () => views.Insert(numeric, "z", null!), -1);
            ten.Forget();
            numeric.Close();
            dictionary.Close();
            Check.Refused("a looked-up value after its dictionary closed", () => views.Snapshot(found, "tree"), Views.Stale);
            found.Forget();
            grown.Close();
            less.Close();
        }
        rootView = views.Root(Views.NestedTrees, NestedBranch(P("b", Leaf(7)), P("a", NestedBranch(P("k", Leaf(big))))));
        Is(rootView, "nested", nested, "the nested dictionary is in canonical order");
        var foundBranch = views.Lookup(rootView, "a");
        var deeper = views.Lookup(foundBranch, "k");
        Is(deeper, "nested", Leaf(big), "a lookup inside a looked-up branch");
        Check.Refused("an absent nested key", () => views.Lookup(foundBranch, "a"), Views.Missing);
        Check.Refused("a repeated nested key", () => views.Root(Views.NestedTrees, NestedBranch(P("a", Leaf(1)), P("a", Leaf(2)))), Views.Rejected);
        nestedPart = views.Root(Views.NestedTrees, nestedOther);
        var grownNested = views.Insert(rootView, "c", nestedPart);
        Is(grownNested, "nested", NestedBranch(P("a", NestedBranch(P("k", Leaf(big)))), P("b", Leaf(7)), P("c", nestedOther)), "an inserted nested key");
        Check.Refused("a key of a nested leaf", () => views.Lookup(nestedPart, "a"));
        foundBranch.Forget();
        deeper.Forget();
        foreach (var owner in new[] { rootView, grownNested, nestedPart, part }) owner.Close();
        Check.That(Held() == (0, 0), "nothing is left after the edits");

        // A failed allocation changes nothing, and the next call works.
        rootView = RootAt(Views.Tree);
        part = views.Root(Views.Tree, other);
        var dictionaryView = RootAt(Views.EntryTrees);
        var held = views.Counts();
        var failing = new (string Label, Action Attempt)[]
        {
            ("a root", () => views.Root(Views.Tree, tree)),
            ("a retain", () => views.Retain(rootView)),
            ("a pass", () => views.Pass(Views.Tree, rootView)),
            ("an element edit", () => views.ReplaceElement(rootView, 0, part)),
            ("a variant edit", () => views.ReplaceVariant(rootView, part)),
            ("an insert", () => views.Insert(dictionaryView, "c", part)),
            ("a removal", () => views.Remove(dictionaryView, "a")),
            ("a snapshot", () => views.Snapshot(rootView, "tree")),
        };
        foreach (var (label, attempt) in failing)
        {
            Check.Refused($"{label} with a failed allocation", () =>
            {
                views.FailAfter(0);
                try
                {
                    attempt();
                }
                finally
                {
                    views.FailAfter(null);
                }
            }, Views.Alloc);
        }
        var now = views.Counts();
        Check.That((now.Owners, now.Live, now.Passes) == (held.Owners, held.Live, held.Passes), "failed allocations changed no count");
        Is(rootView, "tree", tree, "the tree is as it was");
        Is(dictionaryView, "entries", dict, "the dictionary is as it was");
        object tooDeep = Leaf(1);
        for (var step = 0; step < 200; step++) tooDeep = Branch(tooDeep);
        Check.Refused("a tree 200 steps deep", () => views.Root(Views.Tree, tooDeep), Views.Limit);

        // A token is checked field by field. A changed token reaches nothing and harms nothing.
        for (var word = 0; word < 4; word++)
        {
            foreach (var bit in new[] { 0, 21, 42, 63 })
            {
                var forged = Forge(rootView, word, bit);
                Check.Refused($"a snapshot with bit {bit} of word {word} changed", () => views.Snapshot(forged, "tree"));
                Check.Refused($"a retain with bit {bit} of word {word} changed", () => views.Retain(forged));
                Check.Refused($"a child with bit {bit} of word {word} changed", () => views.Child(forged, 0));
                Check.Refused($"an edit with bit {bit} of word {word} changed", () => views.ReplaceVariant(rootView, forged));
                Check.Refused($"a close with bit {bit} of word {word} changed", () => forged.Close());
                forged.Forget();
                Is(rootView, "tree", tree, "the real owner is unharmed");
            }
        }
        var zero = rootView.Copy();
        zero.Forget();
        zero.Close();
        Check.Refused("a snapshot through the zero token", () => views.Snapshot(zero, "tree"));
        Check.Refused("a retain of the zero token", () => views.Retain(zero));
        Check.Refused("an unknown shape", () => views.Snapshot(rootView, "forest"), -1);

        // A ticket carries an owner from one holder to the next, once.
        var twin = views.Retain(rootView);
        var borrow = views.Child(rootView, 0);
        Check.Refused("transferring a borrow", () => views.Transfer(borrow));
        var sourceCopy = rootView.Copy();
        var beforeTransfer = Held();
        var ticket = views.Transfer(rootView);
        Check.That(!rootView.IsOpen && ticket.IsOpen, "a transfer zeroes its source");
        Check.That(Held() == (beforeTransfer.Item1, beforeTransfer.Item2 - 1), "the ticket still owns the value and the borrow is gone");
        Check.Refused("the source after a transfer", () => views.Snapshot(sourceCopy, "tree"), Views.Stale);
        Check.Refused("a borrow of the source after a transfer", () => views.Snapshot(borrow, "tree"), Views.Stale);
        Check.Refused("a ticket used as a view", () => views.Snapshot(ticket, "tree"));
        var spent = ticket.Copy();
        var taken = views.Take(ticket);
        Check.That(!ticket.IsOpen && taken.IsOpen, "a take zeroes its ticket");
        Is(taken, "tree", tree, "the taken owner");
        Check.Refused("taking a spent ticket", () => views.Take(spent), Views.Stale);
        var ownerCopy = taken.Copy();
        Check.Refused("taking an owner token", () => views.Take(ownerCopy));
        Is(taken, "tree", tree, "the owner is unharmed by that");
        var unclaimed = views.Transfer(taken);
        unclaimed.Close();
        Is(twin, "tree", tree, "a retained twin is unaffected by transfers");
        foreach (var leftover in new[] { sourceCopy, borrow, spent, ownerCopy }) leftover.Forget();

        // vo_info reports on a live view and changes nothing.
        var info = views.Info(twin);
        var secondTwin = views.Retain(twin);
        Check.That(views.Info(secondTwin) == info, "equal views report alike");
        secondTwin.Close();
        Check.That(info.Size == 3, "a tree of three children has size 3");
        var flatRoot = RootAt(Views.Entries);
        var nestedRoot = RootAt(Views.Nested);
        Check.That(views.Info(flatRoot).Size == 3 && views.Info(nestedRoot).Size == 2, "pairs report their number of pairs");
        flatRoot.Close();
        nestedRoot.Close();

        // A view belongs to the context that made it. A second context is separate.
        var second = new Views(package);
        var theirs = second.Root(Views.Tree, other);
        Check.Refused("a view of another context", () => views.Snapshot(theirs, "tree"));
        Check.Refused("retaining a view of another context", () => views.Retain(theirs));
        Check.Refused("the second context reading a view of the first", () => second.Snapshot(twin, "tree"));
        var foreignTicket = views.Transfer(twin);
        Check.Refused("the second context taking a ticket of the first", () => second.Take(foreignTicket));
        twin = views.Take(foreignTicket);
        Check.Same(second.Snapshot(theirs, "tree"), other, "the second context serves its own view");
        // What destroying a context that still holds an owner says is recorded, not required.
        var destroyWithOwner = second.Destroy();
        if (destroyWithOwner != 0)
        {
            theirs.Close();
            Check.That(second.Destroy() == Views.Ok, "the second context is destroyed once it is empty");
        }
        theirs.Forget();
        Check.That(!second.IsOpen, "the second context is gone");
        Check.Refused("a call on the destroyed context", () => second.Counts(), Views.Stale);
        Is(twin, "tree", tree, "the first context is unaffected");
        foreach (var owner in new[] { twin, part, dictionaryView }) owner.Close();

        var final = views.Counts();
        Check.That((final.Owners, final.Live) == (0, 0), "every owner is closed");
        Check.That(views.Destroy() == Views.Ok, "the context is destroyed");
        Check.Report("views", new() { ["sites"] = sites.Length, ["destroyWithLiveOwner"] = destroyWithOwner, ["owners"] = final.Owners, ["live"] = final.Live });
    }
}
