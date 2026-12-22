import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.flow.first
import org.leanbridge.workshop.kotlin.Api

class Meter(var level: Long) {
    fun read() = level
    fun identity() = this
}

fun main() = runBlocking {
    val meter = Meter(21)
    Api.bindHosts(Meter::class).use { api ->
        check(api.update(box = meter, value = 34) == 34L)
        check(api.echo(box = meter) === meter)
        check(api.boxes(box = meter, fail = false).first() === meter)
        check(api.relay(box = meter, visit = { it }) === meter)
        check(api.identity(box = meter) === meter)
    }
    println("level=" + meter.level + " same=" + (meter.identity() === meter))
}
