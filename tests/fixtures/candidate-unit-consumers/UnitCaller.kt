import org.leanbridge.callables.Api
import org.leanbridge.callables.Unit as LeanUnit

fun main() {
    var observations = 0
    fun observe(value: LeanUnit) {
        check(value === LeanUnit.INSTANCE) { "not the public Unit singleton" }
        observations++
    }
    Api.callUnit(LeanUnit.INSTANCE, ::observe)
    Api.twiceUnit(LeanUnit.INSTANCE, ::observe)
    check(observations == 3)
    val marker = IllegalStateException("unit callback")
    try {
        Api.callUnit(LeanUnit.INSTANCE) { value -> observe(value); throw marker }
        error("callback failure was lost")
    } catch (e: IllegalStateException) { if (e !== marker) throw e }
    Api.callUnit(LeanUnit.INSTANCE, ::observe)
    check(observations == 5)
    println("kotlin: Unit.INSTANCE x5; same exception; recovered")
}
