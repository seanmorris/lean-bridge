using System;
using LeanBridge.TariffQuotes;

internal static class Program {
    static void Check(bool ok) { if (!ok) throw new InvalidOperationException("wrong installed result"); }
    static void Stale(int status, Action use) {
        try { use(); } catch (LeanBridgeException e) when (e.Status == status) { return; }
        throw new InvalidOperationException("expired callable accepted");
    }
    static void Run(uint value) {
        uint hits = 0;
        var row = new TariffInput(n => 40 + n + ++hits);
        uint a = Api.ApplyTariffWithHostFields(row,2), b = Api.ApplyTariffWithHostFields(row,2);
        using (var dead = Api.EchoTariffWithHostFields(row).Quote) Stale(10, () => dead.Invoke(2));
        Check(a == 43 && b == 44 && hits == 2);
        PackQuoteArgument0Closure view = null!, kept = null!;
        var marker = new ApplicationException("reject"); uint incoming;
        using (var source = Api.MakeTariff(value).Quote) {
            try { Api.VisitApplicationQuote(source.AsCallback, (q,n) => throw marker,1); throw new InvalidOperationException("lost exception"); }
            catch (ApplicationException e) { Check(ReferenceEquals(e,marker)); }
            incoming = Api.VisitApplicationQuote(source.AsCallback, (q,n) => { view=q; kept=q.Retain(); return q.Invoke(n); },2);
        }
        Stale(4, () => view.Invoke(1));
        using (kept) using (var fallback = Api.MakeTariff(800).Quote) {
            uint retained = kept.Invoke(3);
            StagedQuoteArgument0ClosureCallback choose = n => { Check(n == 9); return kept; };
            uint staged = Api.StagedQuote(OwnedCallbacks.WithRecovery(choose,fallback),9,4);
            Check(incoming == unchecked(value+2) && retained == unchecked(value+3) && staged == unchecked(value+4));
            Console.WriteLine($"{value},{a},{b},{hits},{incoming},{retained},{staged}");
        }
    }
    public static void Main() { foreach (uint n in new uint[]{0,40,4294967294}) Run(n); }
}
