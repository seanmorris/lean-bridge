using System;
using System.Numerics;
using LeanBridge.Dependentfin;
class Consumer {
    static void Main() {
        BigInteger n = BigInteger.One << 130;
        Console.WriteLine(Api.Mirror(n + 1, n));
        try { Api.Label(n, n, n, "edge"); throw new Exception("accepted the live bound"); }
        catch (ArgumentException expected) when (!(expected is ArgumentOutOfRangeException)) { Console.WriteLine(expected.Message); }
        Console.WriteLine(Api.Label(n, n + 1, n, "edge"));
    }
}
