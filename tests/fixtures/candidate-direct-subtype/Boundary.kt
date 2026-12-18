import java.math.BigInteger
import org.leanbridge.structuralsubtypes.kotlin.Api

fun main() {
    println(Api.scalar(BigInteger.ONE.shiftLeft(130) + BigInteger.valueOf(7)))
    try {
        Api.scalar(BigInteger.ZERO)
        error("accepted zero")
    } catch (e: IllegalArgumentException) {
        check(e::class.java == IllegalArgumentException::class.java && e.message == "arg0 was rejected by StructuralSubtypes.checkedPositive")
        println("checkedPositive rejected zero")
    }
    println(Api.scalar(BigInteger.ONE))
}
