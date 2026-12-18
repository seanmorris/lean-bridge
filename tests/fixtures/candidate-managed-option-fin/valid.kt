import java.math.BigInteger
import org.leanbridge.finreplies.kotlin.Api
import org.leanbridge.finreplies.kotlin.Option

private fun n(i: Long) = BigInteger.valueOf(i)
fun main() {
    val wide = BigInteger("184467440737095516170")
    check(Api.maybe { Option.none() } == n(28))
    check(Api.maybe { Option.some(n(4)) } == n(200))
    val seen = mutableListOf<BigInteger>()
    check(Api.maybe { seen.add(it); Option.some(it) } == n(100))
    check(seen == listOf(n(0), n(1), n(2), n(3)))
    check(Api.none0 { Option.none() } == n(11))
    check(Api.wide { Option.some(wide - n(1)) } == wide)
    check(Api.wide { Option.none() } == n(0))
    check(Api.twice({ Option.some(n(4)) }, { it + n(1) }) == n(101))
    println("option-fin-valid:8")
}
