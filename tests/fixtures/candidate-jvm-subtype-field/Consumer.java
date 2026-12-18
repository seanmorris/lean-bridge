import java.math.BigInteger;
import org.leanbridge.nestedcheckedrecords.Api;
import org.leanbridge.nestedcheckedrecords.Packet;

final class Consumer {
    private static String refuse(Packet packet, String expected) {
        try { Api.first(packet); }
        catch (IllegalArgumentException e) {
            if (e.getClass() != IllegalArgumentException.class || !expected.equals(e.getMessage())) throw e;
            return e.getMessage();
        }
        throw new AssertionError("accepted invalid packet");
    }
    public static void main(String[] args) {
        BigInteger zero = BigInteger.ZERO, wide = BigInteger.ONE.shiftLeft(130).add(BigInteger.valueOf(7));
        Packet valid = new Packet(zero, wide), badWord = new Packet(zero, zero);
        System.out.println(Api.first(valid));
        System.out.println(refuse(badWord, "ROUTE_PREFIX0.word was rejected by NestedCheckedRecords.mkWord"));
        if (!badWord.word().equals(zero)) throw new AssertionError("failed word check mutated the field");
        System.out.println(refuse(new Packet(BigInteger.TWO, BigInteger.ONE), "ROUTE_PREFIX0 was rejected by NestedCheckedRecords.mkPacket"));
        System.out.println(Api.first(valid));
    }
}
