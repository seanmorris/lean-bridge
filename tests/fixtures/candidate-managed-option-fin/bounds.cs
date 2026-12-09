using System;
using System.Collections.Generic;
using System.Linq;
using System.Numerics;
using LeanBridge.Finreplies;

static class Consumer {
    static void Check(bool ok) { if (!ok) throw new Exception("incorrect rejection or recovery"); }
    static void Reject(Action run, BigInteger bound) {
        try { run(); }
        catch (Exception e) when (e.Message.Contains("callback result") && e.Message.Contains($"Fin {bound} bound")) { return; }
        throw new Exception("accepted an invalid callback reply");
    }
    public static void Main() {
        var wide = BigInteger.Parse("184467440737095516170");
        foreach (var bad in new BigInteger[] {5, BigInteger.One << 200}) {
            var seen = new List<BigInteger>();
            Reject(() => Api.Maybe(i => { seen.Add(i); return Option<BigInteger>.Some(i == 2 ? bad : i); }), 5);
            Check(seen.SequenceEqual(new BigInteger[] {0, 1, 2}));
            Check(Api.Maybe(_ => Option<BigInteger>.Some(4)) == 200);
        }
        Reject(() => Api.None0(_ => Option<BigInteger>.Some(0)), 0);
        Check(Api.None0(_ => Option<BigInteger>.None) == 11);
        foreach (var bad in new[] {wide, wide + 1}) {
            Reject(() => Api.Wide(_ => Option<BigInteger>.Some(bad)), wide);
            Check(Api.Wide(_ => Option<BigInteger>.Some(wide - 1)) == wide);
        }
        var after = new List<BigInteger>();
        BigInteger Next(BigInteger x) { after.Add(x); return x + 1; }
        Reject(() => Api.Twice(_ => Option<BigInteger>.Some(5), Next), 5);
        Check(after.Count == 0);
        Check(Api.Twice(_ => Option<BigInteger>.Some(4), Next) == 101 && after.SequenceEqual(new BigInteger[] {50}));
        Console.WriteLine("option-fin-bounds:6-refused:6-recovered:continuation-suppressed");
    }
}
