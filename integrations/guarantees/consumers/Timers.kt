import java.math.BigInteger
import kotlinx.coroutines.flow.count
import kotlinx.coroutines.runBlocking
import org.leanbridge.timers.kotlin.Api

fun main() = runBlocking {
    val task: BigInteger = Api.immediate(n = BigInteger.valueOf(41))
    val count = Api.units(n = BigInteger.TWO).count()
    check(runCatching { Api.immediate(n = BigInteger.ONE.negate()) }.exceptionOrNull() is IllegalArgumentException)
    val retry = Api.immediate(n = BigInteger.ZERO)
    println("task=$task stream=$count recovered=$retry")
}
