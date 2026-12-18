import java.math.BigInteger;
import org.leanbridge.defaults.Api;
import org.leanbridge.defaults.Option;
final class Consumer {
    public static void main(String[] args) {
        var n=BigInteger.ONE.shiftLeft(160).add(BigInteger.ONE);
        if (!Api.natural(n).equals(n) || Api.word(0xffffffffL)!=0xffffffffL) throw new AssertionError();
        if (Api.character(0x1f9ea)!=0x1f9ea || !Api.text("").isEmpty()) throw new AssertionError();
        if (!Api.present(Option.none()).equals(Option.none()) || !Api.present().equals(Option.some(9L))) throw new AssertionError();
        System.out.println(Api.natural());System.out.println(Api.natural(n));System.out.println(Api.word());
    }
}
