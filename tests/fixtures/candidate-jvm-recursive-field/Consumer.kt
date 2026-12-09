import org.leanbridge.recursive.kotlin.*

private fun empty() = TreeBranch(emptyArray())
private fun wrap(tree: Tree) = Envelope(tree, emptyArray(), Option.none(), Result.err("unused"), Option.none())
private fun depth(tree: Tree): Int {
    var node = tree
    var count = 0
    while ((node as TreeBranch).children.isNotEmpty()) {
        check(node.children.size == 1 && ++count <= 12)
        node = node.children[0]
    }
    return count
}
fun main() {
    Wire.method(Api::class.java, "envelope", Envelope::class.java, Envelope::class.java)
    for (n in listOf(0, 12)) {
        var original: Tree = empty()
        repeat(n) { original = TreeBranch(arrayOf(original)) }
        val input = wrap(original)
        val output = Api.envelope(input)
        check(input !== output && input == output)
        var left = input.tree
        var right = output.tree
        for (i in 0..n) {
            val a = (left as TreeBranch).children
            val b = (right as TreeBranch).children
            check(left !== right && a !== b && a.size == b.size)
            if (i < n) { left = a[0]; right = b[0] }
        }
        if (n != 0) (input.tree as TreeBranch).children[0] = empty()
        val observed = depth(output.tree)
        check(observed == n)
        Wire.result("envelope/depth-" + n, Wire.integer(observed), true)
    }
    val children = arrayOf<Tree>(empty())
    val cycle = TreeBranch(children)
    children[0] = cycle
    val failure = Wire.reject(IllegalArgumentException::class.java) { Api.envelope(wrap(cycle)) }
    val recovered = depth(Api.envelope(wrap(empty())).tree)
    check(recovered == 0)
    Wire.rejected("envelope/cycle", failure, Wire.integer(recovered))
    Wire.finish("kotlin", "org.leanbridge.recursive.kotlin", KotlinVersion.CURRENT.toString(), Api::class.java)
}
