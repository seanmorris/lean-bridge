import org.leanbridge.tariff_quotes.kotlin.*

private fun stale(code: Int, use: () -> kotlin.Unit) {
    val error = runCatching(use).exceptionOrNull()
    check(error is LeanBridgeException && error.status() == code)
}
private fun exercise(base: Long) {
    var hits = 0
    val row = TariffInput(quote = { n -> 40 + n + (++hits) })
    val a = Api.applyTariffWithHostFields(row,2); val b = Api.applyTariffWithHostFields(row,2)
    Api.echoTariffWithHostFields(row).quote.use { f -> stale(10) { f.invoke(2) } }
    check(a == 43L && b == 44L && hits == 2)
    lateinit var view: PackQuoteArgument0Closure
    lateinit var kept: PackQuoteArgument0Closure
    val marker = IllegalStateException("reject")
    val incoming = Api.makeTariff(base).quote.use { source ->
        check(runCatching { Api.visitApplicationQuote(source.asCallback(), { _,_ -> throw marker },1) }.exceptionOrNull() === marker)
        Api.visitApplicationQuote(source.asCallback(), { q,n -> view=q; kept=q.retain(); q.invoke(n) },2)
    }
    stale(4) { view.invoke(1) }
    kept.use { f -> Api.makeTariff(800).quote.use { fallback ->
        val retained = f.invoke(3)
        val choose = StagedQuoteArgument0ClosureCallback { n -> check(n == 9L); f }
        val staged = Api.stagedQuote(OwnedCallbacks.withRecovery(choose,fallback),9,4)
        check(incoming == ((base+2) and 0xffffffffL) && retained == ((base+3) and 0xffffffffL) && staged == ((base+4) and 0xffffffffL))
        println(listOf(base,a,b,hits,incoming,retained,staged).joinToString(","))
    } }
}
fun main() { for (base in listOf(0L,40L,4294967294L)) exercise(base) }
