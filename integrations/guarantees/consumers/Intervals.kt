import java.math.BigInteger
import org.leanbridge.intervals.Api.ValidationException
import org.leanbridge.intervals.kotlin.Api
import org.leanbridge.intervals.kotlin.Interval

fun main() {
    val good = Interval(lo = BigInteger.valueOf(3), hi = BigInteger.TEN)
    val reversed = Interval(lo = good.hi, hi = good.lo)
    val seven = BigInteger.valueOf(7)
    check(Api.width(value = good) == seven)
    reject(listOf("hi")) { Api.width(value = reversed) }
    reject(listOf("hi")) { Api.WidthInput.create(value = reversed) }
    check(Api.WidthInput.create(value = good).run() == seven)

    val rows = arrayOf(arrayOf(good), arrayOf(good, good, reversed))
    reject(listOf(1, 2, "hi")) { Api.widths(rows = rows) }
    reject(listOf(1, 2, "hi")) { Api.WidthsInput.create(rows = rows) }
    rows[1][2] = good
    val checked = Api.WidthsInput.create(rows = rows)
    rows[1][2] = reversed
    check(checked.run()[1][2] == seven)
    check(Api.width(value = good) == seven)
    println("width=7 snapshot=7")
}

private fun reject(path: List<Any>, call: () -> Unit) {
    try {
        call()
        error("Expected a reversed interval")
    } catch (error: ValidationException) {
        check(error.code() == "interval.reversed")
        check(error.argument() == 0 && error.path() == path)
        check(error.parameters().isEmpty())
        println("${error.code()} $path")
    }
}
