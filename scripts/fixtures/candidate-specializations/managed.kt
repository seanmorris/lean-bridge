import java.math.BigInteger
import org.leanbridge.specialized.Api
fun main() {
    val methods = Api::class.java.declaredMethods
    val absent = listOf("echo","choose","first","duplicate").count { name -> methods.none { it.name == name } }
    for (n in listOf(BigInteger.ZERO, BigInteger.ONE.shiftLeft(130) + BigInteger.valueOf(7))) {
        try { Api.echoNat(BigInteger.valueOf(-1)); error("negative Nat accepted") }
        catch (expected: IllegalArgumentException) { }
        println(listOf(methods.size, absent, Api.chooseWord(false,42), Api.echoNat(n), Api.doubleNat(n)).joinToString(","))
    }
}
