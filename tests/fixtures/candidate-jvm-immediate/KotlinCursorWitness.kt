import org.leanbridge.dials.kotlin.Api
import org.leanbridge.dials.CheckedStepError

// Call the frozen top-level entry point before observing its public counters.
private fun exerciseInstalledCursor(args: Array<String>) = main(args)

object KotlinCursorWitness {
    @JvmStatic fun main(args: Array<String>) {
        exerciseInstalledCursor(args)
        println("Kotlin:" + args.single() + ":" + Api.counts() + ":" + Api.closedTickets())
        if (args.single() == "shutdown") return
        Api.checked(1).use { sequence ->
            val cursor = sequence.iterator()
            println("item:" + cursor.next())
            try { cursor.next(); error("missing step error") }
            catch (e: CheckedStepError) {
                println(e.declaration() + ":" + e.payload() + ":exhausted=" + !cursor.hasNext())
            }
        }
    }
}
