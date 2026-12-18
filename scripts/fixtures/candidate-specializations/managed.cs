using System;
using System.Linq;
using System.Numerics;
using LeanBridge.Specialized;
class Consumer {
    static void Main() {
        var methods = typeof(Api).GetMethods();
        var absent = new[]{"Echo","Choose","First","Duplicate"}.Count(n => typeof(Api).GetMember(n).Length == 0);
        foreach (var n in new[]{BigInteger.Zero, (BigInteger.One << 130) + 7}) {
            try { Api.EchoNat(-1); throw new Exception("negative Nat accepted"); }
            catch (ArgumentOutOfRangeException) { }
            Console.WriteLine($"{methods.Length},{absent},{Api.ChooseWord(false,42)},{Api.EchoNat(n)},{Api.DoubleNat(n)}");
        }
    }
}
