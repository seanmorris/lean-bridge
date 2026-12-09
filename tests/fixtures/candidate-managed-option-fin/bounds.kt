import java.math.BigInteger
import org.leanbridge.finreplies.FnNatToNat
import org.leanbridge.finreplies.kotlin.Api
import org.leanbridge.finreplies.kotlin.Option

private fun n(i: Long) = BigInteger.valueOf(i)
private fun reject(bound: BigInteger, run: () -> Unit) {
    try { run() } catch (e: RuntimeException) {
        val message = e.message.orEmpty()
        if ("callback result" in message && "Fin $bound bound" in message) return
        throw e
    }
    error("accepted an invalid callback reply")
}
fun main() {
    val wide = BigInteger("184467440737095516170")
    for (bad in listOf(n(5), n(1).shiftLeft(200))) {
        val seen = mutableListOf<BigInteger>()
        reject(n(5)) { Api.maybe { i -> seen.add(i); Option.some(if (i == n(2)) bad else i) } }
        check(seen == listOf(n(0), n(1), n(2)))
        check(Api.maybe { Option.some(n(4)) } == n(200))
    }
    reject(n(0)) { Api.none0 { Option.some(n(0)) } }
    check(Api.none0 { Option.none() } == n(11))
    for (bad in listOf(wide, wide + n(1))) {
        reject(wide) { Api.wide { Option.some(bad) } }
        check(Api.wide { Option.some(wide - n(1)) } == wide)
    }
    val after = mutableListOf<BigInteger>()
    val next = FnNatToNat { x -> after.add(x); x + n(1) }
    reject(n(5)) { Api.twice({ Option.some(n(5)) }, next) }
    check(after.isEmpty())
    check(Api.twice({ Option.some(n(4)) }, next) == n(101) && after == listOf(n(50)))
    println("option-fin-bounds:6-refused:6-recovered:continuation-suppressed")
}
