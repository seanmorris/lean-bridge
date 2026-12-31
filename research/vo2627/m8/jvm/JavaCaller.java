import org.leanbridge.probe.*;
import java.math.BigInteger;
import java.nio.file.Path;
import java.util.concurrent.*;
import static java.math.BigInteger.*;

public final class JavaCaller {
    static int checks, rejected;
    static final String key = "n\0💠";
    static final BigInteger big = ONE.shiftLeft(4096).add(valueOf(91));
    static final Tree leaf = new TreeLeaf(big), other = new TreeLeaf(TEN);
    static final Tree tree = new TreeChildren(new Tree[]{leaf,other});
    static final CheckedNat good = new CheckedNat(big,TWO), bad = new CheckedNat(ONE,ZERO);
    static final NestedTree nl = new NestedTreeLeaf(big), nest = branch(key,nl);
    static final TreeEntries pairs = entries("2","10"), sorted = entries("10","2"), duplicate = entries("x","x");
    @SuppressWarnings("unchecked")
    static NestedTree branch(String k, NestedTree n) {
        return new NestedTreeBranch(new EntriesTreeXa5cab6a4da16(new Pair[]{new Pair<>(k,n)}));
    }
    @SuppressWarnings("unchecked")
    static TreeEntries entries(String... keys) {
        Pair<String,Tree>[] p = new Pair[keys.length];
        for(int i=0;i<p.length;i++) p[i] = new Pair<>(keys[i],leaf);
        return new TreeEntries(p);
    }
    static void ok(boolean b) { if(!b) throw new AssertionError("check " + checks); checks++; }
    static void same(Object actual, Object expected) {
        ok(actual != expected && actual.equals(expected) && actual.hashCode() == expected.hashCode());
    }
    static void reject(int code, Runnable action) {
        try { action.run(); throw new AssertionError("expected refusal " + code); }
        catch (LeanBridgeException e) { if(code != e.status()) throw e; }
        catch (IllegalStateException e) { if(code != -1) throw e; }
        catch (NullPointerException | IllegalArgumentException e) { if(code != -2) throw e; }
        catch (OutOfMemoryError e) { if(code != -3 || !e.getMessage().startsWith("Native copied")) throw e; }
        rejected++;
        ok(Views.copies() == 0);
    }
    static void report(String suite) {
        System.out.println(suite + " " + checks + " " + rejected);
        checks = rejected = 0;
    }
    static void copies() {
        A a = new A(TEN);
        B b = new B(ONE);
        var box = new BoxNatX147a015d954d(big);
        var outer = new BoxBoxNatXa3d2fa259440(box);
        var eq = new EqBoxStringtoBEqX69293ace6600(key);
        var w3 = new Width3NatX10ea96993390(big);
        var w4 = new Width4NatXbd3b5ba6c46a(big);
        var even = new Even(Option.some(new Odd(Option.some(new Even(Option.none())))));
        var treeBox = new TreeBox(tree);
        var direct = new ChainNatX4714c02ae5a1(big, Option.none());
        var child = new NatChild(new NatParent(big), Option.some(new NatChild(new NatParent(TEN), Option.none())));
        var left = new LeftNat(big, Option.some(new RightNatXacdd2451aa4a(Option.none())));
        var right = new RightNat(Option.some(new LeftNatX6e43cc965486(big, Option.none())));
        var chain = new NatChain(big, Option.some(new NatChain(ONE,Option.none())));
        var text = new TextChain(key, Option.some(new TextChain("tail",Option.none())));
        var outline = new OutlineNode(new ChildrenOutlineXe1ad25684518(new Outline[]{new OutlineTip(big)}));
        var tag = new TreeTag(big);
        same(Api.first(a),a);
        same(Api.second(b),b);
        same(Api.nestedBox(outer),outer);
        same(Api.bare(box),box);
        same(Api.box(treeBox),treeBox);
        same(Api.standard(eq),eq);
        same(Api.both(even),even);
        same(Api.width3(w3),w3);
        same(Api.width4(w4),w4);
        same(Api.nested(nest),nest);
        same(Api.checked(good),good);
        same(Api.directChain(direct),direct);
        same(Api.entries(duplicate),duplicate);
        same(Api.inherited(child),child);
        same(Api.left(left),left);
        same(Api.right(right),right);
        same(Api.natChain(chain),chain);
        same(Api.textChain(text),text);
        same(Api.outline(outline),outline);
        same(Api.phantom(tag),tag);
        same(Api.tree(tree),tree);
        same(Api.repeated(a,a),new Pair<>(a,a));
        same(Api.swapAliases(new Pair<>(a,b),new Pair<>(b,a)),new Pair<>(b,a));
        same(Api.ordered(new Pair<>(big,key),new Pair<>(key,TEN)),new Pair<>(new Pair<>(big,key),new Pair<>(key,TEN)));
        same(Api.twice(good,good),new Pair<>(good,good));
        same(Api.resultOnly(TEN),Option.some(new CheckedNat(TEN,TEN)));
        ok(!Api.resultOnly(ZERO).isSome());
        reject(4,()->Api.checked(bad));
        reject(4,()->Api.twice(good,bad));
        reject(-2,()->Api.tree(null));
        reject(-2,()->Api.tree(new TreeLeaf(null)));
        reject(-2,()->Api.tree(new TreeChildren(new Tree[]{null})));
        reject(-2,()->Api.tree(new TreeLeaf(ONE.negate())));
        reject(-2,()->Api.textChain(new TextChain("\ud800",Option.none())));
        Tree[] mutable = {tree,tree};
        var detached = (TreeChildren)Api.tree(new TreeChildren(mutable));
        mutable[0] = leaf;
        ok(detached.xs()[0].equals(tree) && detached.xs()[0] != detached.xs()[1]);
        mutable[0] = new TreeChildren(mutable);
        reject(-2,()->Api.tree(mutable[0]));
        Tree deep = leaf;
        for(int i=0;i<63;i++) deep = new TreeChildren(new Tree[]{deep});
        same(Api.tree(deep),deep);
        Tree beyond = new TreeChildren(new Tree[]{deep});
        reject(-2,()->Api.tree(beyond));
        Views.failCopyAfter(0);
        try { reject(-3,()->Api.tree(tree)); } finally { Views.failCopyAfter(-1); }
        same(Api.tree(tree),tree);
        report("copies");
    }
    static void dictionaries() {
        var keys = entries("𐀀","\ue000","é","e\u0301","2","10","01","\0","");
        var expected = entries("","\0","01","10","2","e\u0301","é","\ue000","𐀀");
        same(Api.hashTrees(keys),expected);
        same(Api.entryTrees(keys),expected);
        same(Api.nestedTrees(nest),nest);
        reject(4,()->Api.badNested(nest));
        reject(4,()->Api.badEntries(pairs));
        reject(-2,()->Api.hashTrees(entries("\udfff")));
        for(String k:new String[]{"","\0","01","1e3","9223372036854775808",key,"💠","\ue000","e\u0301"}) {
            reject(4,()->Api.entryTrees(entries(k,k)));
            reject(4,()->Api.hashTrees(entries(k,k)));
            same(Api.entryTrees(entries(k)),entries(k));
        }
        report("dictionaries");
    }
    static void views() throws Throwable {
        var s = Views.open();
        try(s) {
            var parent = s.tree(tree);
            var child = parent.child(0);
            try(var saved = child.retain(); parent; child) {
                same(saved.snapshot(),leaf);
                long n = s.snapshots();
                try(var passed = parent.passBack()) {
                    ok(n == s.snapshots() && s.passes() == 1);
                    same(passed.snapshot(),tree);
                }
                try(var edited = parent.replaceElement(1,child); var root = parent.replaceVariant(child)) {
                    same(edited.snapshot(),new TreeChildren(new Tree[]{leaf,leaf}));
                    same(root.snapshot(),leaf);
                }
                reject(6,()->parent.child(8));
                reject(1,child::transfer);
                try(var ticket = parent.transfer(); var fresh = ticket.take()) {
                    reject(-1,parent::snapshot);
                    reject(5,child::snapshot);
                    reject(-1,ticket::take);
                    same(fresh.snapshot(),tree);
                }
                same(saved.snapshot(),leaf);
            }
            ok(s.owners()==0 && s.slots()==0);
            try(var c = s.checked(good); var p = c.passBack(); var e = p.replaceFields(new CheckedNat(TEN,ONE))) {
                same(e.snapshot(),new CheckedNat(TEN,ONE));
                reject(4,()->c.replaceFields(bad));
                same(c.snapshot(),good);
            }
            try(var r = s.entries(duplicate); var p = r.passBack(); var z = s.nested(nest); var q = z.passBack()) {
                same(p.snapshot(),duplicate);
                reject(1,()->p.lookup("x"));
                same(q.snapshot(),nest);
            }
            try(var r = s.nestedTrees(nest); var p = r.passBack(); var c = p.nestedLookup(key);
                var a = p.insert("new",c); var b = a.remove("new")) {
                same(c.snapshot(),nl);
                same(b.snapshot(),nest);
            }
            for(boolean hash:new boolean[]{false,true}) {
                reject(4,()->{ if(hash) s.hashTrees(duplicate); else s.entryTrees(duplicate); });
                try(var r = hash ? s.hashTrees(pairs) : s.entryTrees(pairs); var p = r.passBack();
                    var x = s.tree(other); var a = p.insert(key,x); var b = a.remove(key); var found = a.lookup(key)) {
                    same(found.snapshot(),other);
                    same(p.snapshot(),sorted);
                    same(b.snapshot(),sorted);
                    reject(4,()->a.insert(key,x));
                    reject(6,()->p.lookup(key));
                }
            }
            try(var root = s.tree(tree)) {
                var token = new AssertionError("callback");
                try { root.visit(()->{ reject(7,s::close); throw token; }); throw new AssertionError(); }
                catch(AssertionError thrown) { ok(thrown == token); }
                root.visit(()->same(root.snapshot(),tree));
                var worker = new FutureTask<>(()->{
                    try { root.snapshot(); return false; } catch(IllegalStateException expected) {}
                    try { Api.tree(leaf); return false; } catch(IllegalStateException expected) {}
                    try { root.close(); return false; } catch(IllegalStateException expected) { return true; }
                });
                Thread.startVirtualThread(worker);
                ok(worker.get());
                s.failAfter(0);
                try { reject(3,root::snapshot); } finally { s.failAfter(-1); }
                same(root.snapshot(),tree);
            }
            ok(s.slots()==0 && s.owners()==0 && Views.copies()==0);
        }
        s.close();
        reject(-1,()->s.tree(leaf));
        report("views");
    }
    public static void main(String[] args) throws Throwable {
        ok(Path.of(Api.class.getProtectionDomain().getCodeSource().getLocation().toURI()).equals(Path.of(args[0])));
        long t = System.nanoTime();
        same(Api.tree(tree),tree);
        long cold = System.nanoTime()-t;
        copies();
        dictionaries();
        views();
        for(int i=0;i<256;i++) same(Api.tree(tree),tree);
        long start = System.nanoTime();
        for(int i=0;i<512;i++) same(Api.tree(tree),tree);
        System.out.println("timing " + cold + " " + (System.nanoTime()-start));
        ok(Views.copies()==0);
        report("warm");
    }
}
