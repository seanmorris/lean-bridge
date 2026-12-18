import java.math.BigInteger
import org.leanbridge.nestedcheckedrecords.kotlin.Api
import org.leanbridge.nestedcheckedrecords.kotlin.Packet

private fun refuse(packet: Packet, expected: String): String {
    try { Api.first(packet) }
    catch (e: IllegalArgumentException) {
        check(e::class.java == IllegalArgumentException::class.java && e.message == expected)
        return expected
    }
    error("accepted invalid packet")
}
fun main() {
    val zero = BigInteger.ZERO
    val valid = Packet(zero, BigInteger.ONE.shiftLeft(130) + BigInteger.valueOf(7))
    val badWord = Packet(zero, zero)
    println(Api.first(valid))
    println(refuse(badWord, "ROUTE_PREFIX0.word was rejected by NestedCheckedRecords.mkWord"))
    check(badWord.word == zero)
    println(refuse(Packet(BigInteger.TWO, BigInteger.ONE), "ROUTE_PREFIX0 was rejected by NestedCheckedRecords.mkPacket"))
    println(Api.first(valid))
}
