import org.leanbridge.host_null_demo.Api;

final class Bounds {
    public static void main(String[] args) throws Exception {
        for (long n : new long[]{0L, 0xffff_ffffL})
            if (!Long.valueOf(n).equals(Api.echo(n))) throw new AssertionError("UInt32 boundary");
        for (long n : new long[]{-1L, 0x1_0000_0000L}) {
            try { Api.echo(n); }
            catch (IllegalArgumentException expected) { continue; }
            throw new AssertionError("Invalid UInt32 was accepted");
        }
        if (Api.echo(null) != null || !Long.valueOf(17L).equals(Api.echo(17L)))
            throw new AssertionError("Nullable recovery");
        System.out.println("host-null-java:2-bounds:2-refusals:recovered");
        var type = Api.class;
        var jar = java.nio.file.Path.of(type.getProtectionDomain().getCodeSource().getLocation().toURI());
        if (!jar.endsWith("org/leanbridge/host-null-demo/1.0.0/host-null-demo-1.0.0.jar"))
            throw new AssertionError("API did not load from the Maven deployment");
        try (var stream = type.getResourceAsStream("Api.class")) {
            var hash = java.security.MessageDigest.getInstance("SHA-256").digest(stream.readAllBytes());
            System.out.println("api:" + java.util.HexFormat.of().formatHex(hash));
        }
    }
}
