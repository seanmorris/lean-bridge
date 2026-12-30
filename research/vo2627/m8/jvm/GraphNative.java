package org.leanbridge.probe;

import java.lang.foreign.*;
import java.lang.invoke.*;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import static java.lang.foreign.ValueLayout.*;

final class _GraphNative {
    static final String BASE = "@BASE@", COMPONENT = "@COMPONENT@";
    static final String[] FUNCTIONS = {@FUNCTIONS@};
    private static final String[] HASHES = {@HASHES@};
    private static final int[][] LAYOUTS = {@LAYOUTS@};
    static final Linker LINK = Linker.nativeLinker();
    static final MemoryLayout TOKEN = MemoryLayout.structLayout(JAVA_LONG, JAVA_LONG, JAVA_LONG, JAVA_LONG);
    private static final Map<String, MethodHandle> functions = new HashMap<>();
    private static SymbolLookup copies, views;
    private static Thread owner;
    private static boolean retired;
    private static _GraphRuntime.Target[] targets;

    static boolean loaded() { return targets != null; }
    static void check() {
        if (Thread.currentThread() != owner || retired)
            throw new IllegalStateException("Use the opening thread of a healthy runtime");
    }
    static synchronized _GraphRuntime.Target[] resolve() {
        if (owner != null) { check(); return targets; }
        owner = Thread.currentThread();
        retired = true;
        try {
            Path lib = Path.of(System.getProperty("vo.sdk")).toRealPath().resolve("lib");
            String[] names = {"libleanshared.so","libvo_graph.so","libvo_copies.so","libvo_views.so"};
            for (int i = 0; i < names.length; ++i) {
                var digest = MessageDigest.getInstance("SHA-256");
                try (var in = Files.newInputStream(lib.resolve(names[i]))) {
                    byte[] buffer = new byte[131072];
                    for (int n; (n = in.read(buffer)) != -1;) digest.update(buffer, 0, n);
                }
                if (!HexFormat.of().formatHex(digest.digest()).equals(HASHES[i]))
                    throw new SecurityException("SDK digest mismatch for " + names[i]);
            }
            for (var node : _GraphTypes.CATALOG.nodes()) {
                var wanted = LAYOUTS[node.id()];
                if (node.size() != wanted[0] || node.alignment() != wanted[1])
                    throw new IllegalStateException("Native layout " + node.id());
            }
            var order = System.getProperty("vo.first", "copies");
            if (order.equals("views")) views = SymbolLookup.libraryLookup(lib.resolve(names[3]), Arena.global());
            copies = SymbolLookup.libraryLookup(lib.resolve(names[2]), Arena.global());
            if (order.equals("copies")) views = SymbolLookup.libraryLookup(lib.resolve(names[3]), Arena.global());
            var a = (MemorySegment)bind(copies, "copy_runtime_identity", "p").invokeExact();
            var b = (MemorySegment)bind(views, "view_runtime_identity", "p").invokeExact();
            if (a.address() == 0 || a.address() != b.address()) throw new IllegalStateException("Different Lean runtimes");
            try (var arena = Arena.ofConfined()) {
                var open = bind(copies, "probe_open", "iip");
                if ((int)open.invokeExact(1, arena.allocateFrom(BASE)) != 0) throw new IllegalStateException("SDK identity");
            }
            var clear = MethodHandles.lookup().findStatic(_GraphNative.class,"clear",
                MethodType.methodType(void.class, MemorySegment.class));
            var lifecycle = new _GraphRuntime.Lifecycle() {
                public void before() { check(); }
                public void after() { check(); }
                public void poison() { retired = true; }
            };
            var result = new _GraphRuntime.Target[FUNCTIONS.length];
            for (int i = 0; i < result.length; ++i) {
                int arity = _GraphTypes.CATALOG.parameters()[i].length;
                var fn = bind(copies, FUNCTIONS[i], "i" + "p".repeat(arity + 1));
                result[i] = new _GraphRuntime.Target(fn, null, clear, lifecycle);
            }
            targets = result;
            retired = false;
            return targets;
        } catch (Throwable e) { throw new IllegalStateException("Cannot open native graph", e); }
    }

    // Follow the two leading fields of the installed header's inline clear functions.
    static void clear(MemorySegment output) throws Throwable {
        var owner = output.get(ADDRESS, 0);
        if (owner.address() == 0) return;
        var release = output.get(ADDRESS, 8);
        if (release.address() == 0) { retired = true; throw new IllegalStateException("Missing release"); }
        output.fill((byte)0);
        LINK.downcallHandle(release, FunctionDescriptor.ofVoid(ADDRESS)).invokeExact(owner);
    }
    private static MemoryLayout layout(int code) {
        return switch (code) {
            case 'p' -> ADDRESS; case 'i' -> JAVA_INT; case 'l' -> JAVA_LONG; case 'v' -> TOKEN;
            default -> throw new IllegalArgumentException();
        };
    }
    private static MethodHandle bind(SymbolLookup source, String symbol, String signature) {
        var args = signature.substring(1).chars().mapToObj(_GraphNative::layout).toArray(MemoryLayout[]::new);
        var fd = signature.charAt(0) == '-' ? FunctionDescriptor.ofVoid(args)
            : FunctionDescriptor.of(layout(signature.charAt(0)), args);
        return LINK.downcallHandle(source.find(symbol).orElseThrow(), fd);
    }
    static Object invoke(String name, String signature, Object... args) {
        check();
        var fn = functions.computeIfAbsent(name + signature, k ->
            bind(name.startsWith("vo_") ? views : copies, name, signature));
        try { return fn.invokeWithArguments(args); }
        catch (Throwable failure) { throw new IllegalStateException(name, failure); }
    }
}
