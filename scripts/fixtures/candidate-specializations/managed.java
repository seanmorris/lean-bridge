import java.math.BigInteger;
import org.leanbridge.specialized.Api;
class Consumer {
    public static void main(String[] args) {
        int absent = 0;
        for (String name : new String[]{"echo","choose","first","duplicate"})
            if (java.util.Arrays.stream(Api.class.getDeclaredMethods()).noneMatch(m -> m.getName().equals(name))) absent++;
        for (BigInteger n : new BigInteger[]{BigInteger.ZERO, BigInteger.ONE.shiftLeft(130).add(BigInteger.valueOf(7))}) {
            try { Api.echoNat(BigInteger.valueOf(-1)); throw new AssertionError("negative Nat accepted"); }
            catch (IllegalArgumentException expected) { }
            System.out.println(Api.class.getDeclaredMethods().length + "," + absent + "," + Api.chooseWord(false,42) + "," + Api.echoNat(n) + "," + Api.doubleNat(n));
        }
    }
}
