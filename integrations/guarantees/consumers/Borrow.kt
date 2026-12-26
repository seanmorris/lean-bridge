import java.math.BigInteger
import org.leanbridge.owned_aggregates.kotlin.*

fun main() {
    Api.newTicket(BigInteger.valueOf(42), "window").use { ticket ->
        ticket.share().use { alias ->
            Api.retainTicket(ticket).use { view ->
                view.retain().use { independent ->
                    failure(1) { Api.mixedTicket(view, ticket) }
                    check(Api.serial(view.get()).intValueExact() == 42)
                    Api.transferTicket(value = ticket).use { moved ->
                        check(ticket.isClosed && alias.isClosed && view.isClosed)
                        check(moved.get().sameIdentity(independent.get()))
                        failure(4) { view.get() }
                    }
                    check(Api.serial(independent.get()).intValueExact() == 42)
                }
            }
        }
    }
    Api.newTicket(BigInteger.ONE, "close").use { ticket ->
        ticket.share().use { shared ->
            Api.retainTicket(ticket).use { view ->
                ticket.close()
                check(Api.serial(view.get()).intValueExact() == 1)
                shared.close()
                failure(4) { view.get() }
            }
        }
    }
    println("rejected=1 expired=4 retained=42")
}

private fun failure(status: Int, call: () -> Unit) {
    try {
        call()
        error("Expected status $status")
    } catch (error: LeanBridgeException) {
        check(error.status() == status)
    }
}
