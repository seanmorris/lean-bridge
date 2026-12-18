using System;
using System.Numerics;
using System.Text;
using LeanBridge.Defaults;
static class Consumer {
    static void Main() {
        var n=(BigInteger.One << 160)+BigInteger.One;
        if (Api.Natural(n)!=n || Api.Word(uint.MaxValue)!=uint.MaxValue) throw new Exception("integer boundary");
        if (Api.Character(new Rune(0x1f9ea))!=new Rune(0x1f9ea) || Api.Text("")!="") throw new Exception("text boundary");
        if (Api.Present(Option<uint>.None)!=Option<uint>.None || Api.Present()!=Option<uint>.Some(9u)) throw new Exception("omitted vs absent");
        Console.WriteLine(Api.Natural());Console.WriteLine(Api.Natural(n));Console.WriteLine(Api.Word());
    }
}
