import org.leanbridge.probe.Live
import org.leanbridge.probe.Views
import org.leanbridge.probe.kotlin.*
import org.leanbridge.probe.kotlin.Pair
import java.math.BigInteger.*
import java.nio.file.Path
import java.util.concurrent.FutureTask

private var checks = 0
private var rejected = 0
private val big = ONE.shiftLeft(4096) + TEN
private const val key = "n\u0000💠"
private val leaf: Tree = TreeLeaf(big)
private val other: Tree = TreeLeaf(TWO)
private val tree = TreeChildren(arrayOf(leaf,other))
private val good = CheckedNat(big,TWO)
private val bad = CheckedNat(ONE,ZERO)
private val nl: NestedTree = NestedTreeLeaf(big)
private fun branch(vararg keys: String) =
    NestedTreeBranch(EntriesTreeXa5cab6a4da16(Array(keys.size) { Pair(keys[it],nl) }))
private val nest = branch(key)
private fun entries(vararg keys: String) = TreeEntries(Array(keys.size) { Pair(keys[it],leaf) })
private val duplicate = entries("x","x")
private val pairs = entries("2","10")
private val ordered = entries("10","2")

private fun ok(b: Boolean) {
    check(b) { "Kotlin check $checks" }
    checks++
}
private fun same(result: Any, expected: Any) {
    ok(result !== expected && result == expected && result.hashCode() == expected.hashCode())
}
private fun reject(code: Int, action: () -> Unit) {
    try {
        action()
        throw AssertionError("expected refusal $code")
    } catch(e: Throwable) {
        val matches = when (e) {
            is LeanBridgeException -> code == e.status()
            is IllegalStateException -> code == -1
            is IllegalArgumentException, is NullPointerException -> code == -2
            is OutOfMemoryError -> code == -3 && e.message.orEmpty().startsWith("Native copied")
            else -> false
        }
        if (!matches) throw e
    }
    rejected++
    ok(Views.copies() == 0L)
}
private fun report(suite: String) {
    println("$suite $checks $rejected")
    checks = 0
    rejected = 0
}

private fun copies() {
    val a = A(TWO)
    val b = B(TEN)
    same(Api.first(a),a)
    same(Api.second(b),b)
    same(Api.repeated(a,a),Pair(a,a))
    same(Api.ordered(Pair(big,key),Pair(key,TEN)),Pair(Pair(big,key),Pair(key,TEN)))
    same(Api.swapAliases(Pair(a,b),Pair(b,a)),Pair(b,a))
    same(Api.twice(good,good),Pair(good,good))
    same(Api.resultOnly(TWO),Option.some(CheckedNat(TWO,TWO)))
    ok(!Api.resultOnly(ZERO).isSome())
    same(Api.checked(good),good)
    same(Api.entries(duplicate),duplicate)
    same(Api.nested(nest),nest)
    same(Api.tree(tree),tree)
    val box = BoxNatX147a015d954d(big)
    same(Api.bare(box),box)
    BoxBoxNatXa3d2fa259440(box).let { same(Api.nestedBox(it),it) }
    TreeBox(tree).let { same(Api.box(it),it) }
    TreeTag(big).let { same(Api.phantom(it),it) }
    Width3NatX10ea96993390(big).let { same(Api.width3(it),it) }
    Width4NatXbd3b5ba6c46a(big).let { same(Api.width4(it),it) }
    EqBoxStringtoBEqX69293ace6600(key).let { same(Api.standard(it),it) }
    LeftNat(big,Option.some(RightNatXacdd2451aa4a(Option.none()))).let { same(Api.left(it),it) }
    RightNat(Option.some(LeftNatX6e43cc965486(big,Option.none()))).let { same(Api.right(it),it) }
    NatChild(NatParent(big),Option.none()).let { same(Api.inherited(it),it) }
    NatChain(big,Option.some(NatChain(TWO,Option.none()))).let { same(Api.natChain(it),it) }
    TextChain(key,Option.some(TextChain("",Option.none()))).let { same(Api.textChain(it),it) }
    ChainNatX4714c02ae5a1(big,Option.none()).let { same(Api.directChain(it),it) }
    Even(Option.some(Odd(Option.some(Even(Option.none()))))).let { same(Api.both(it),it) }
    OutlineNode(ChildrenOutlineXe1ad25684518(arrayOf(OutlineTip(big)))).let { same(Api.outline(it),it) }
    reject(4) { Api.checked(bad) }
    reject(4) { Api.twice(good,bad) }
    reject(-2) { Api.tree(TreeLeaf(-ONE)) }
    reject(-2) { Api.textChain(TextChain("\udfff",Option.none())) }
    // Simulate a Java caller of the Kotlin signature and a nullable array element.
    reject(-2) {
        try { Api::class.java.getMethod("tree",Tree::class.java).invoke(null,null) }
        catch(e: java.lang.reflect.InvocationTargetException) { throw e.targetException }
    }
    @Suppress("UNCHECKED_CAST")
    val missing = arrayOfNulls<Tree>(1) as Array<Tree>
    reject(-2) { Api.tree(TreeChildren(missing)) }
    val data = arrayOf<Tree>(tree,tree)
    val result = Api.tree(TreeChildren(data)) as TreeChildren
    data[0] = leaf
    ok(result.xs[0] == tree && result.xs[0] !== result.xs[1])
    data[0] = TreeChildren(data)
    reject(-2) { Api.tree(data[0]) }
    var deep = leaf
    repeat(63) { deep = TreeChildren(arrayOf(deep)) }
    same(Api.tree(deep),deep)
    reject(-2) { Api.tree(TreeChildren(arrayOf(deep))) }
    Views.failCopyAfter(0)
    try { reject(-3) { Api.tree(tree) } } finally { Views.failCopyAfter(-1) }
    same(Api.tree(tree),tree)
    report("copies")
}

private fun dictionaries() {
    val keys = entries("𐀀","\ue000","é","e\u0301","2","10","01","\u0000","")
    val expected = entries("","\u0000","01","10","2","e\u0301","é","\ue000","𐀀")
    same(Api.hashTrees(keys),expected)
    same(Api.entryTrees(keys),expected)
    same(Api.nestedTrees(nest),nest)
    reject(4) { Api.badNested(nest) }
    reject(4) { Api.badEntries(pairs) }
    reject(-2) { Api.entryTrees(entries("\ud800")) }
    for(k in listOf("","\u0000","01","1e3","9223372036854775808",key,"💠","\ue000","e\u0301")) {
        reject(4) { Api.hashTrees(entries(k,k)) }
        reject(4) { Api.entryTrees(entries(k,k)) }
        reject(4) { Api.nestedTrees(branch(k,k)) }
        same(Api.hashTrees(entries(k)),entries(k))
    }
    report("dictionaries")
}

private fun views() {
    val s = Live.open()
    s.use {
        val root = s.tree(tree)
        val child = root.child(0)
        child.retain().use { saved ->
            root.use {
                val before = s.snapshots()
                root.passBack().use { p ->
                    ok(before == s.snapshots() && s.passes() == 1L)
                    same(p.snapshot(),tree)
                }
                root.replaceVariant(child).use { same(it.snapshot(),leaf) }
                root.replaceElement(1,child).use { same(it.snapshot(),TreeChildren(arrayOf(leaf,leaf))) }
                reject(1) { child.transfer() }
                reject(6) { root.child(12) }
                root.transfer().use { ticket ->
                    ticket.take().use { taken ->
                        reject(-1) { ticket.take() }
                        reject(-1) { root.snapshot() }
                        reject(5) { child.snapshot() }
                        same(taken.snapshot(),tree)
                    }
                }
            }
            child.close()
            same(saved.snapshot(),leaf)
        }
        ok(s.owners()==0L && s.slots()==0L)
        s.checked(good).use { checked ->
            checked.passBack().use { same(it.snapshot(),good) }
            checked.replaceFields(CheckedNat(TEN,TWO)).use { same(it.snapshot(),CheckedNat(TEN,TWO)) }
            reject(4) { checked.replaceFields(bad) }
        }
        s.entries(duplicate).use { raw ->
            raw.passBack().use { same(it.snapshot(),duplicate) }
            reject(1) { raw.lookup("x") }
        }
        s.nested(nest).use { raw -> raw.passBack().use { same(it.snapshot(),nest) } }
        s.nestedTrees(nest).use { r ->
            r.passBack().use { same(it.snapshot(),nest) }
            r.nestedLookup(key).use { c ->
                same(c.snapshot(),nl)
                r.insert("new",c).use { a -> a.remove("new").use { same(it.snapshot(),nest) } }
            }
        }
        for(start in listOf(s::entryTrees,s::hashTrees)) {
            reject(4) { start(duplicate) }
            start(pairs).use { r ->
                r.passBack().use { same(it.snapshot(),ordered) }
                reject(6) { r.lookup(key) }
                s.tree(other).use { x ->
                    r.insert(key,x).use { a ->
                        a.lookup(key).use { same(it.snapshot(),other) }
                        a.remove(key).use { same(it.snapshot(),ordered) }
                        reject(4) { a.insert(key,x) }
                    }
                }
            }
        }
        s.tree(tree).use { live ->
            val cause = AssertionError("visit")
            try {
                live.visit { reject(7) { s.close() }; throw cause }
                error("lost callback failure")
            } catch (e: AssertionError) { ok(e === cause) }
            live.visit { same(live.snapshot(),tree) }
            val task = FutureTask {
                listOf<() -> Any>({ live.snapshot() }, { Api.tree(tree) }, { live.close() }).all {
                    runCatching(it).exceptionOrNull() is IllegalStateException
                }
            }
            Thread.startVirtualThread(task)
            ok(task.get())
            s.failAfter(0)
            try { reject(3) { live.snapshot() } } finally { s.failAfter(-1) }
            same(live.snapshot(),tree)
        }
        ok(s.slots()==0L && s.owners()==0L && Views.copies()==0L)
    }
    s.close()
    reject(-1) { s.tree(tree) }
    report("views")
}

fun main(args: Array<String>) {
    ok(Path.of(Api::class.java.protectionDomain.codeSource.location.toURI()) == Path.of(args.single()))
    val t = System.nanoTime()
    same(Api.tree(tree),tree)
    val cold = System.nanoTime()-t
    copies()
    dictionaries()
    views()
    repeat(256) { same(Api.tree(tree),tree) }
    val start = System.nanoTime()
    repeat(512) { same(Api.tree(tree),tree) }
    println("timing " + cold + " " + (System.nanoTime()-start))
    ok(Views.copies()==0L)
    report("warm")
}
