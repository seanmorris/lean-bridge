package org.leanbridge.probe;

import java.lang.foreign.*;
import java.lang.invoke.*;
import java.util.Objects;
import static java.lang.foreign.ValueLayout.*;
import static org.leanbridge.probe._GraphNative.*;

/** One owning thread and one context. Use a separate catalogue for each language. */
public final class Views<C,T,E,N> implements AutoCloseable {
    private static final int[] TYPES = {0, 36, 47, 49, 42, 49, 49, 42};
    private static final String[] SHAPES = {"", "checked", "tree", "entries", "nested", "entries", "entries", "nested"};
    private final _GraphTypes.Catalog catalog;
    private final Arena arena;
    private final MemorySegment pointer;
    private boolean closed;

    public static Views<CheckedNat,Tree,TreeEntries,NestedTree> open() {
        return new Views<>(_GraphTypes.CATALOG);
    }
    Views(_GraphTypes.Catalog catalog) {
        resolve();
        this.catalog = catalog;
        arena = Arena.ofConfined();
        try {
            pointer = arena.allocate(ADDRESS);
            call("open", "ipp", 1, arena.allocateFrom(COMPONENT), pointer);
        } catch (Throwable e) { arena.close(); throw e; }
    }
    private static void call(String name, String args, Object... values) {
        int status = (int)invoke("vo_" + name, "i" + args, values);
        if (status != 0) throw new LeanBridgeException(status, "View " + name + " returned " + status, null);
    }
    private MemorySegment ctx() {
        check();
        if (closed) throw new IllegalStateException("Closed context");
        return pointer.get(ADDRESS, 0);
    }
    @Override public void close() {
        check();
        if (closed) return;
        call("destroy","p",pointer);
        closed = true;
        arena.close();
    }
    public long owners() { return (long)invoke("vo_owners","lp",ctx()); }
    public long slots() { return (long)invoke("vo_live","lp",ctx()); }
    public long passes() { return (long)invoke("vo_passes","lp",ctx()); }
    public long snapshots() { return (long)invoke("vo_snapshots","lp",ctx()); }
    public static long copies() { return (long)invoke("probe_live","l"); }
    public void failAfter(long n) { invoke("vo_fail_after","-pl",ctx(),n); }
    public static void failCopyAfter(long n) { invoke("probe_fail_after","-l",n); }

    public Handle<C> checked(C value) { return root(1,value); }
    public Handle<T> tree(T value) { return root(2,value); }
    public Handle<E> entries(E value) { return root(3,value); }
    public Handle<N> nested(N value) { return root(4,value); }
    public Handle<E> entryTrees(E value) { return root(5,value); }
    public Handle<E> hashTrees(E value) { return root(6,value); }
    public Handle<N> nestedTrees(N value) { return root(7,value); }

    private MemorySegment input(int type, Object value, _GraphRuntime.Scope scope) {
        try (var validation = new _GraphRuntime.Scope(true)) {
            _GraphRuntime.write(catalog, type, value, validation);
        }
        return _GraphRuntime.write(catalog, type, value, scope);
    }
    private <X> Handle<X> root(int site, X value) {
        var context = ctx();
        try (var scope = new _GraphRuntime.Scope(false)) {
            var raw = input(TYPES[site], value, scope);
            return make(site, out -> {
                if (site <= 2) call(SHAPES[site], "ppp",context,raw,out);
                else call(SHAPES[site],"pipp",context,site,raw,out);
            });
        }
    }
    private <X> Handle<X> make(int site, java.util.function.Consumer<MemorySegment> create) {
        ctx();
        var result = new Handle<X>(site);
        try { create.accept(result.token); return result; }
        catch (Throwable e) { result.storage.close(); throw e; }
    }
    public final class Handle<X> implements AutoCloseable {
        private final int site;
        private final Arena storage = Arena.ofConfined();
        private final MemorySegment token = storage.allocate(TOKEN);
        private boolean ticket;
        private Handle(int site) { this.site = site; }
        private MemorySegment current() {
            ctx();
            if (ticket || !storage.scope().isAlive()) throw new IllegalStateException("Inactive View");
            return token;
        }
        public Handle<X> retain() { return make(site, out -> call("retain","pvp",ctx(),current(),out)); }
        public Handle<X> passBack() { return make(site, out -> call("pass","pivp",ctx(),site,current(),out)); }
        public Handle<T> child(int index) {
            if (site != 2 || index < 0) throw new IllegalArgumentException("Expected tree index");
            return make(2, out -> call("child","pvip",ctx(),current(),index,out));
        }
        public Handle<T> lookup(String key) {
            if (site != 3 && site != 5 && site != 6) throw new IllegalArgumentException("Expected entries");
            return find(key,2);
        }
        public Handle<N> nestedLookup(String key) {
            if (site != 7) throw new IllegalArgumentException("Expected nested dictionary");
            return find(key,7);
        }
        private <Y> Handle<Y> find(String key, int tag) {
            try (var scope = new _GraphRuntime.Scope(false)) {
                var raw = input(52,key,scope);
                return make(tag, out -> call("lookup","pvpp",ctx(),current(),raw,out));
            }
        }
        public Handle<X> insert(String key, Handle<?> next) {
            try (var scope = new _GraphRuntime.Scope(false)) {
                var raw = input(52,key,scope);
                return make(site,out -> call("insert","pvpvp",ctx(),current(),raw,next.current(),out));
            }
        }
        public Handle<X> remove(String key) {
            try (var scope = new _GraphRuntime.Scope(false)) {
                var raw = input(52,key,scope);
                return make(site,out -> call("remove","pvpp",ctx(),current(),raw,out));
            }
        }
        public Handle<X> replaceFields(C value) {
            try (var scope = new _GraphRuntime.Scope(false)) {
                var raw = input(36,value,scope);
                return make(site,out -> call("replace_fields","pvpp",ctx(),current(),raw,out));
            }
        }
        public Handle<X> replaceElement(int i, Handle<?> next) {
            return make(site,out -> call("replace_element","pvivp",ctx(),current(),i,next.current(),out));
        }
        public Handle<X> replaceVariant(Handle<?> next) {
            return make(site,out -> call("replace_variant","pvvp",ctx(),current(),next.current(),out));
        }
        public Handle<X> transfer() {
            Handle<X> result = make(site,out -> call("transfer","ppp",ctx(),current(),out));
            result.ticket = true;
            storage.close();
            return result;
        }
        public Handle<X> take() {
            if (!ticket || !storage.scope().isAlive()) throw new IllegalStateException("Inactive ticket");
            Handle<X> result = make(site,out -> call("take","ppp",ctx(),token,out));
            storage.close();
            return result;
        }
        @SuppressWarnings("unchecked")
        public X snapshot() {
            var node = catalog.nodes()[TYPES[site]];
            try (var scope = new _GraphRuntime.Scope(false)) {
                var raw = scope.allocate(node.size(), node.alignment());
                try {
                    call("snapshot_" + SHAPES[site],"pvp",ctx(),current(),raw);
                    return (X)_GraphRuntime.read(catalog,node.id(),raw,scope);
                } finally {
                    try { clear(raw); }
                    catch (Throwable e) { throw new IllegalStateException("Snapshot release", e); }
                }
            }
        }
        public void visit(Runnable action) throws Throwable {
            var callback = new Callback(Objects.requireNonNull(action));
            try (var scope = Arena.ofConfined()) {
                var stub = LINK.upcallStub(Callback.METHOD.bindTo(callback),FunctionDescriptor.ofVoid(ADDRESS),scope);
                call("visit","pvpp",ctx(),current(),stub,MemorySegment.NULL);
            }
            if (callback.error != null) throw callback.error;
        }
        @Override public void close() {
            check();
            if (!storage.scope().isAlive()) return;
            if (!closed) {
                try { call("close","pp",ctx(),token); }
                catch (LeanBridgeException e) { if (e.status() != 5) throw e; }
            }
            storage.close();
        }
    }

    private static final class Callback {
        final Runnable action;
        Throwable error;
        Callback(Runnable action) { this.action = action; }
        // No managed exception can unwind through a native FFM upcall.
        void run(MemorySegment ignored) {
            try { action.run(); } catch (Throwable e) { error = e; }
        }
        static final MethodHandle METHOD;
        static {
            try {
                METHOD = MethodHandles.lookup().findVirtual(Callback.class, "run",
                    MethodType.methodType(void.class,MemorySegment.class));
            } catch (ReflectiveOperationException e) { throw new ExceptionInInitializerError(e); }
        }
    }
}
