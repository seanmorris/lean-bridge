import org.leanbridge.native_fin.Api;
import java.math.BigInteger;

final class Consumer {
    public static void main(String[] args) {
        for (int i = 0; i < 10; i++)
            if (!Api.mirror(BigInteger.valueOf(i)).equals(BigInteger.valueOf(9 - i))) throw new AssertionError(i);
        var last = BigInteger.ONE.shiftLeft(70).subtract(BigInteger.ONE);
        System.out.println("direct-fin: " + Api.only(BigInteger.ZERO) + " " + Api.wrap(BigInteger.valueOf(14))
            + " " + Api.succHuge(last) + " " + Api.label(BigInteger.valueOf(11), BigInteger.valueOf(3), "slot"));
    }
}
