import java.math.BigInteger
import org.leanbridge.dependentfin.Api
fun main() {
    val n = BigInteger.ONE.shiftLeft(130)
    println(Api.mirror(n + BigInteger.ONE, n))
    try { Api.label(n, n, n, "edge"); error("accepted the live bound") }
    catch (expected: IllegalArgumentException) { println(expected.message) }
    println(Api.label(n, n + BigInteger.ONE, n, "edge"))
}
