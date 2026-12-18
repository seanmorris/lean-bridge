using System;
using System.Globalization;
using System.Numerics;
using LeanBridge.Structuralsubtypes;

class Consumer {
    static void Main() {
        var wide = (BigInteger.One << 130) + 7;
        Console.WriteLine(Api.Scalar(wide).ToString(CultureInfo.InvariantCulture));
        try {
            Api.Scalar(BigInteger.Zero);
            throw new Exception("accepted zero");
        } catch (ArgumentException e) when (e.GetType() == typeof(ArgumentException) &&
            e.Message == "arg0 was rejected by StructuralSubtypes.checkedPositive") {
            Console.WriteLine("checkedPositive rejected zero");
        }
        Console.WriteLine(Api.Scalar(BigInteger.One));
    }
}
