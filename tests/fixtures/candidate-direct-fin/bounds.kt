import org.leanbridge.native_fin.Api
import java.math.BigInteger

fun main() {
    for (i in 0L..9L) check(Api.mirror(BigInteger.valueOf(i)) == BigInteger.valueOf(9L - i))
    val last = BigInteger.ONE.shiftLeft(70) - BigInteger.ONE
    println(listOf("direct-fin:", Api.only(BigInteger.ZERO), Api.wrap(BigInteger.valueOf(14)),
        Api.succHuge(last), Api.label(BigInteger.valueOf(11), BigInteger.valueOf(3), "slot")).joinToString(" "))
}
