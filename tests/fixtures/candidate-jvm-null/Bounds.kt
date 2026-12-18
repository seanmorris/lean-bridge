import org.leanbridge.host_null_demo.kotlin.Api

object Bounds {
    @JvmStatic fun main(args: Array<String>) {
        for (n in longArrayOf(0L, 0xffff_ffffL)) check(Api.echo(n) == n)
        for (n in longArrayOf(-1L, 0x1_0000_0000L)) {
            try { Api.echo(n) }
            catch (expected: IllegalArgumentException) { continue }
            error("Invalid UInt32 was accepted")
        }
        check(Api.echo(null) == null && Api.echo(17L) == 17L)
        println("host-null-kotlin:2-bounds:2-refusals:recovered")
        val type = Api::class.java
        val jar = java.nio.file.Path.of(type.protectionDomain.codeSource.location.toURI())
        check(jar.endsWith("org/leanbridge/host-null-demo/1.0.0/host-null-demo-1.0.0.jar"))
        type.getResourceAsStream("Api.class")!!.use {
            val hash = java.security.MessageDigest.getInstance("SHA-256").digest(it.readAllBytes())
            println("api:" + java.util.HexFormat.of().formatHex(hash))
        }
    }
}
