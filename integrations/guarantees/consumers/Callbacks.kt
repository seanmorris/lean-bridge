import java.math.BigInteger.*
import org.leanbridge.callbacksubtypes.Api.ValidationIssue
import org.leanbridge.callbacksubtypes.WithRecovery
import org.leanbridge.callbacksubtypes.kotlin.*

private fun reject(code: String, argument: Int, path: List<Any>, action: () -> Unit) {
    val error = runCatching(action).exceptionOrNull()
    check(error is ValidationIssue)
    if (code == "callback.result") check(error is LeanBridgeException && error.status() == 1)
    else check(error is IllegalArgumentException)
    check(error.code() == "validation.$code" && error.parameters().isEmpty())
    check(error.argument() == argument && error.path() == path)
}

fun main() {
    var calls = 0
    val reply = FnNatToNatHost { calls++; ZERO }
    val invalid = WithRecovery(reply, ZERO)
    reject("callback.recovery", 0, listOf("recovery")) { Api.CallHostInput.create(callback = invalid) }
    reject("callback.recovery", 0, listOf("recovery")) { Api.callHost(callback = invalid) }
    val ready = Api.CallHostInput.create(callback = WithRecovery(reply, ONE))
    check(calls == 0)
    reject("callback.result", 0, listOf("result")) { ready.run() }
    check(calls == 1)
    val sentinel = RuntimeException("application")
    val throwing = Api.CallHostInput.create(WithRecovery(FnNatToNatHost { throw sentinel }, ONE))
    check(runCatching { throwing.run() }.exceptionOrNull() === sentinel)
    check(Api.callHost(callback = WithRecovery(FnNatToNatHost { it }, ONE)) == ONE)
    val mixed = Api.MakeMixedClosureInput.create(ZERO).run()
    mixed.use {
        reject("closure.argument", 1, emptyList()) { mixed.invoke(ONE, ZERO) }
        check(mixed.invoke(ZERO, ONE) == ONE)
        Api.MakeContainerClosureInput.create(ZERO).run().use { list ->
            reject("closure.argument", 0, listOf(1, "value")) {
                list.invoke(arrayOf(Option.None(), Option.Some(ZERO)))
            }
            check(!list.invoke(arrayOf(Option.None(), Option.Some(ONE))).isSome())
        }
        val nested = Api.CallHostInput.create(WithRecovery(FnNatToNatHost { v -> mixed.invoke(ZERO, v) }, ONE))
        check(nested.run() == ONE)
    }
    check(mixed.isClosed && runCatching { mixed.invoke(ZERO, ONE) }.exceptionOrNull() is IllegalStateException)
    println("fallback=0 replies=$calls path=[1, value] recovered=1 closed=true")
}
