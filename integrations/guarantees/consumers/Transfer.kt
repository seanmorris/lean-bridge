import java.math.BigInteger
import org.leanbridge.owned_aggregates.kotlin.*

fun main() {
    Api.newTicket(BigInteger.valueOf(42), "window").use { ticket ->
        ticket.retain().use { independent ->
            failure(1) {
                Api.bundle(ticket, Option.none(), arrayOf(ticket),
                    emptyArray(), Payload(BigInteger.ZERO, byteArrayOf()))
            }
            check(Api.serial(ticket).intValueExact() == 42)
            Api.retainTicket(ticket = ticket).use { moved ->
                check(ticket.isClosed() && moved.sameIdentity(independent))
                failure(4) { Api.serial(ticket) }
            }
            check(Api.serial(independent).intValueExact() == 42)
            independent.close()
            failure(4) { Api.serial(independent) }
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
