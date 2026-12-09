import java.math.BigInteger;
import java.util.ArrayList;
import java.util.List;
import org.leanbridge.finreplies.Api;
import org.leanbridge.finreplies.Option;

final class Consumer {
    static BigInteger n(long i) { return BigInteger.valueOf(i); }
    static void check(boolean ok) { if (!ok) throw new AssertionError("incorrect bounded reply"); }
    public static void main(String[] args) {
        var wide = new BigInteger("184467440737095516170");
        check(Api.maybe(i -> Option.none()).equals(n(28)));
        check(Api.maybe(i -> Option.some(n(4))).equals(n(200)));
        var seen = new ArrayList<BigInteger>();
        check(Api.maybe(i -> { seen.add(i); return Option.some(i); }).equals(n(100)));
        check(seen.equals(List.of(n(0), n(1), n(2), n(3))));
        check(Api.none0(i -> Option.none()).equals(n(11)));
        check(Api.wide(i -> Option.some(wide.subtract(n(1)))).equals(wide));
        check(Api.wide(i -> Option.none()).equals(n(0)));
        check(Api.twice(i -> Option.some(n(4)), x -> x.add(n(1))).equals(n(101)));
        System.out.println("option-fin-valid:8");
    }
}
