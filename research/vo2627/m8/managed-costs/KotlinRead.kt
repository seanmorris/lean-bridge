import org.leanbridge.probe.Live
import org.leanbridge.probe.Views
import org.leanbridge.probe.kotlin.*
import java.math.BigInteger

private fun value(t: Tree) = (t as TreeLeaf).n.longValueExact()
private fun last(t: Tree) = value((t as TreeChildren).xs[127])
private fun sum(t: Tree) = (t as TreeChildren).xs.sumOf(::value)
fun main(){
    val tree = TreeChildren(Array(128) { TreeLeaf(BigInteger.valueOf(it.toLong())) })
    Blocks.memory("before")
    var start = Blocks.now()
    check(sum(Api.tree(tree))==8128L)
    Blocks.elapsed("first",start)
    start = Blocks.now()
    val s = Live.open()
    Blocks.elapsed("open",start)
    start = Blocks.now()
    val root = s.tree(tree)
    Blocks.elapsed("root",start)
    Blocks.memory("held")
    Blocks.series("one",127,8, {last(Api.tree(tree))}, {last(root.snapshot())},
        {root.child(127).use {value(it.snapshot())}})
    Blocks.series("all",8128,2, {sum(Api.tree(tree))}, {sum(root.snapshot())},
        {(0..127).sumOf { i -> root.child(i).use {value(it.snapshot())} }})
    s.tree(TreeLeaf(BigInteger.valueOf(256))).use { next ->
        Blocks.series("effects",1,8, {root.passBack().close();1L},
            {root.replaceElement(0,next).close();1L}, {
                try {root.child(128);0L}
                catch(e: LeanBridgeException) {if(e.status()==6) 1L else 0L}
            })
        root.replaceElement(0,next).use { edited ->
            check(sum(edited.snapshot())==8384L && sum(root.snapshot())==8128L)
        }
    }
    s.failAfter(0)
    try {root.snapshot();error("missing allocation refusal")}
    catch(e: LeanBridgeException) {check(e.status()==3)}
    finally {s.failAfter(-1)}
    check(sum(root.snapshot())==8128L)
    Blocks.memory("loaded")
    start=Blocks.now()
    root.close()
    Blocks.elapsed("release",start)
    check(s.owners()==0L && s.slots()==0L && s.passes()==56L && Views.copies()==0L)
    println("final "+s.owners()+" "+s.slots()+" "+s.passes()+" "+Views.copies())
    Blocks.memory("empty")
    start=Blocks.now()
    s.close()
    Blocks.elapsed("close",start)
    Blocks.memory("after")
}
