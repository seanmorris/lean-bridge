using System;
using System.Collections.Generic;
using System.Linq;
using System.Numerics;
using LeanBridge.Finreplies;

static class Consumer {
    static void Check(bool ok) { if (!ok) throw new Exception("incorrect bounded reply"); }
    public static void Main() {
        var wide = BigInteger.Parse("184467440737095516170");
        Check(Api.Maybe(_ => Option<BigInteger>.None) == 28);
        Check(Api.Maybe(_ => Option<BigInteger>.Some(4)) == 200);
        var seen = new List<BigInteger>();
        Check(Api.Maybe(i => { seen.Add(i); return Option<BigInteger>.Some(i); }) == 100);
        Check(seen.SequenceEqual(new BigInteger[] {0, 1, 2, 3}));
        Check(Api.None0(_ => Option<BigInteger>.None) == 11);
        Check(Api.Wide(_ => Option<BigInteger>.Some(wide - 1)) == wide);
        Check(Api.Wide(_ => Option<BigInteger>.None) == 0);
        Check(Api.Twice(_ => Option<BigInteger>.Some(4), x => x + 1) == 101);
        Console.WriteLine("option-fin-valid:8");
    }
}
