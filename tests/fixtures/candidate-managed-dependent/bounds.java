import java.math.BigInteger;
import org.leanbridge.dependentfin.Api;
final class Consumer {
    public static void main(String[] args) {
        BigInteger n = BigInteger.ONE.shiftLeft(130);
        System.out.println(Api.mirror(n.add(BigInteger.ONE), n));
        try { Api.label(n, n, n, "edge"); throw new AssertionError("accepted the live bound"); }
        catch (IllegalArgumentException expected) { System.out.println(expected.getMessage()); }
        System.out.println(Api.label(n, n.add(BigInteger.ONE), n, "edge"));
    }
}
