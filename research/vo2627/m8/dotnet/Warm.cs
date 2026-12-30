using System.Diagnostics;
using System.Numerics;
using VoGraph;

// A local startup and warmup check. Each order gets a fresh process.
var tree = new Dictionary<string,object?> { ["kind"] = "leaf", ["n"] = (BigInteger.One << 4096) + 91 };
long t = Stopwatch.GetTimestamp();
var copies = new Copies(new Package(args[0], args[1]));
void RoundTrip()
{
    if (!Values.Same(tree, copies.Call("tree", tree)) || copies.Live != 0)
        throw new Exception("copy or release failed");
}
RoundTrip();
var first = Stopwatch.GetElapsedTime(t).TotalNanoseconds;
for (int i = 0; i < 256; i++) RoundTrip();
t = Stopwatch.GetTimestamp();
for (int i = 0; i < 512; i++) RoundTrip();
Console.WriteLine($"{first:F0} {Stopwatch.GetElapsedTime(t).TotalNanoseconds:F0}");
