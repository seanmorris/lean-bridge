import java.math.BigInteger;
import java.util.ArrayList;
import java.util.List;
import org.leanbridge.finreplies.Api;
import org.leanbridge.finreplies.Option;
import org.leanbridge.finreplies.FnNatToNat;

final class Consumer {
    static BigInteger n(long i) { return BigInteger.valueOf(i); }
    static void check(boolean ok) { if (!ok) throw new AssertionError("incorrect rejection or recovery"); }
    static void reject(Runnable operation, BigInteger bound) {
        try { operation.run(); }
        catch (RuntimeException e) {
            if (e.getMessage() != null && e.getMessage().contains("callback result") && e.getMessage().contains("Fin " + bound + " bound")) return;
            throw e;
        }
        throw new AssertionError("accepted an invalid callback reply");
    }
    public static void main(String[] args) {
        var wide = new BigInteger("184467440737095516170");
        for (var bad : List.of(n(5), n(1).shiftLeft(200))) {
            var seen = new ArrayList<BigInteger>();
            reject(() -> Api.maybe(i -> { seen.add(i); return Option.some(i.equals(n(2)) ? bad : i); }), n(5));
            check(seen.equals(List.of(n(0), n(1), n(2))));
            check(Api.maybe(i -> Option.some(n(4))).equals(n(200)));
        }
        reject(() -> Api.none0(i -> Option.some(n(0))), n(0));
        check(Api.none0(i -> Option.none()).equals(n(11)));
        for (var bad : List.of(wide, wide.add(n(1)))) {
            reject(() -> Api.wide(i -> Option.some(bad)), wide);
            check(Api.wide(i -> Option.some(wide.subtract(n(1)))).equals(wide));
        }
        var after = new ArrayList<BigInteger>();
        FnNatToNat next = x -> { after.add(x); return x.add(n(1)); };
        reject(() -> Api.twice(i -> Option.some(n(5)), next), n(5));
        check(after.isEmpty());
        check(Api.twice(i -> Option.some(n(4)), next).equals(n(101)) && after.equals(List.of(n(50))));
        System.out.println("option-fin-bounds:6-refused:6-recovered:continuation-suppressed");
    }
}
