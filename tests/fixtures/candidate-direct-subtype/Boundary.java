import java.math.BigInteger;
import org.leanbridge.structuralsubtypes.Api;

final class Consumer {
    public static void main(String[] arguments) {
        System.out.println(Api.scalar(BigInteger.ONE.shiftLeft(130).add(BigInteger.valueOf(7))));
        try {
            Api.scalar(BigInteger.ZERO);
            throw new AssertionError("accepted zero");
        } catch (IllegalArgumentException e) {
            if (e.getClass() != IllegalArgumentException.class || !"arg0 was rejected by StructuralSubtypes.checkedPositive".equals(e.getMessage())) throw e;
            System.out.println("checkedPositive rejected zero");
        }
        System.out.println(Api.scalar(BigInteger.ONE));
    }
}
