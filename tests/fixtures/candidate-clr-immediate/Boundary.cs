using System;
using System.Collections.Generic;
using System.IO;
using LeanBridge.Dials;

static class Boundary
{
    static void Main()
    {
        if (File.Exists("state") || Api.Counts() != 0) throw new Exception("dirty application");
        using (var empty = Api.Sequence(0)) {
            Console.WriteLine($"empty:{empty.MoveNext()}");
        }
        using (var it = Api.Units(4)) {
            var seen = new List<bool>();
            while (it.MoveNext()) seen.Add(it.Current.Equals(default(Unit)));
            Console.WriteLine("units:" + string.Join(",", seen));
        }
        try {
            using var never = Api.Checked(0);
            throw new Exception("missing factory error");
        } catch (DeclaredError<string> e) {
            Console.WriteLine(e.Declaration + ":" + e.Payload);
        }
        using (var checkedCursor = Api.Checked(1)) {
            if (!checkedCursor.MoveNext()) throw new Exception("missing checked item");
            Console.WriteLine("item:" + checkedCursor.Current);
            try { checkedCursor.MoveNext(); throw new Exception("missing step error"); }
            catch (DeclaredError<string> e) { Console.WriteLine(e.Declaration + ":" + e.Payload + ":exhausted=" + !checkedCursor.MoveNext()); }
        }
        var recovered = new List<uint>();
        foreach (var item in Api.Sequence(2)) recovered.Add(item);
        Console.WriteLine("recovered:" + string.Join(",", recovered));
        Console.WriteLine("counts:" + Api.Counts());
    }
}
