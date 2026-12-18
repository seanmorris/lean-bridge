import java.math.BigInteger
import org.leanbridge.defaults.kotlin.Api
import org.leanbridge.defaults.kotlin.Option
fun main() {
    val n=BigInteger.ONE.shiftLeft(160)+BigInteger.ONE
    check(Api.natural(n)==n && Api.word(4294967295L)==4294967295L)
    check(Api.character(0x1f9ea)==0x1f9ea && Api.text("").isEmpty())
    check(Api.present(Option.none())==Option.none<Long>() && Api.present()==Option.some(9L))
    println(Api.natural());println(Api.natural(n));println(Api.word())
}
