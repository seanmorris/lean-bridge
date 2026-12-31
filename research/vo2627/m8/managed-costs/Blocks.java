import java.nio.file.Files;
import java.nio.file.Path;
import java.util.function.LongSupplier;

public final class Blocks {
    public static void check(boolean ok) {
        if (!ok) throw new AssertionError("discard observation");
    }
    public static long now() { return System.nanoTime(); }
    public static void elapsed(String key, long start) {
        long ns = now() - start;
        System.out.println(key + " " + ns);
    }
    public static void memory(String name) throws Exception {
        System.gc();
        Runtime runtime = Runtime.getRuntime();
        long used = runtime.totalMemory() - runtime.freeMemory();
        String line = Files.readAllLines(Path.of("/proc/self/status")).stream()
                .filter(s -> s.startsWith("VmRSS:")).findFirst().orElseThrow();
        long rss = Long.parseLong(line.trim().split("\\s+")[1])*1024;
        System.out.println(name + " " + rss + " " + used);
    }
    public static void series(String name, long expected, int count, LongSupplier... ops) {
        for (var op : ops) for (int i=0; i<8; ++i) check(op.getAsLong()==expected);
        for (int batch=0; batch<6; ++batch) {
            long[] times = new long[ops.length];
            for (int j=0; j<ops.length; ++j) {
                int k = (batch+j)%ops.length;
                long start = now();
                for(int n=0; n<count; ++n) check(ops[k].getAsLong()==expected);
                times[k] = now()-start;
            }
            System.out.print(name);
            for (long ns:times) System.out.print(" " + ns);
            System.out.println();
        }
    }
}
