import org.leanbridge.tariff_quotes.*;

public final class Fields {
    static void check(boolean condition) { if (!condition) throw new AssertionError(); }
    static void stale(int code, Runnable use) {
        try { use.run(); throw new AssertionError("expired callable accepted"); }
        catch (LeanBridgeException e) { check(e.status() == code); }
    }
    static void run(long base) {
        int[] hits = {0};
        var row = new TariffInput(x -> 40 + x + ++hits[0]);
        long a = Api.applyTariffWithHostFields(row, 2), b = Api.applyTariffWithHostFields(row, 2);
        try (var dead = Api.echoTariffWithHostFields(row).quote()) { stale(10, () -> dead.invoke(2)); }
        check(a == 43 && b == 44 && hits[0] == 2);
        var marker = new IllegalStateException("reject");
        var views = new PackQuoteArgument0Closure[2];
        long incoming;
        try (var source = Api.makeTariff(base).quote()) {
            try { Api.visitApplicationQuote(source.asCallback(), (q,n) -> { throw marker; }, 1); throw new AssertionError(); }
            catch (IllegalStateException e) { check(e == marker); }
            incoming = Api.visitApplicationQuote(source.asCallback(), (q,n) -> {
                views[0] = q; views[1] = q.retain(); return q.invoke(n);
            }, 2);
        }
        stale(4, () -> views[0].invoke(1));
        try (var kept = views[1]; var fallback = Api.makeTariff(800).quote()) {
            long retained = kept.invoke(3);
            StagedQuoteArgument0ClosureCallback choose = n -> { check(n == 9); return kept; };
            long staged = Api.stagedQuote(OwnedCallbacks.withRecovery(choose, fallback), 9, 4);
            check(incoming == ((base+2)&0xffffffffL) && retained == ((base+3)&0xffffffffL) && staged == ((base+4)&0xffffffffL));
            System.out.printf("%d,%d,%d,%d,%d,%d,%d%n", base,a,b,hits[0],incoming,retained,staged);
        }
    }
    public static void main(String[] args) { for (long n : new long[]{0,40,4294967294L}) run(n); }
}
