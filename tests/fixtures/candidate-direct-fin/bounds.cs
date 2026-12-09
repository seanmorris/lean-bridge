using System;
using System.Numerics;
using LeanBridge.NativeFin;

class Program
{
    static void Main()
    {
        for (int i = 0; i < 10; i++)
            if (Api.Mirror(i) != 9 - i) throw new InvalidOperationException(i.ToString());
        var last = (BigInteger.One << 70) - 1;
        Console.WriteLine($"direct-fin: {Api.Only(0)} {Api.Wrap(14)} {Api.SuccHuge(last)} {Api.Label(11, 3, "slot")}");
    }
}
