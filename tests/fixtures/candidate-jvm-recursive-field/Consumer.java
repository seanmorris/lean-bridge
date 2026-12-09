import org.leanbridge.recursive.*;

public final class Consumer {
    private static TreeBranch empty() { return new TreeBranch(new Tree[0]); }
    private static Envelope wrap(Tree tree) {
        return new Envelope(tree, new Tree[0][], Option.none(), Result.err("unused"), Option.none());
    }
    private static int depth(Tree node) {
        int count = 0;
        while (((TreeBranch) node).children().length != 0) {
            Tree[] children = ((TreeBranch) node).children();
            if (children.length != 1 || ++count > 12) throw new AssertionError("unexpected tree");
            node = children[0];
        }
        return count;
    }
    public static void main(String[] args) throws Exception {
        Wire.method(Api.class, "envelope", Envelope.class, Envelope.class);
        for (int n : new int[]{0, 12}) {
            Tree original = empty();
            for (int i = 0; i < n; i++) original = new TreeBranch(new Tree[]{original});
            Envelope input = wrap(original), output = Api.envelope(input);
            if (input == output || !input.equals(output)) throw new AssertionError("invalid envelope copy");
            Tree left = input.tree(), right = output.tree();
            for (int i = 0; i <= n; i++) {
                Tree[] a = ((TreeBranch) left).children(), b = ((TreeBranch) right).children();
                if (left == right || a == b || a.length != b.length) throw new AssertionError("shared tree");
                if (i < n) { left = a[0]; right = b[0]; }
            }
            if (n != 0) ((TreeBranch) input.tree()).children()[0] = empty();
            int observed = depth(output.tree());
            if (observed != n) throw new AssertionError("field changed with input");
            Wire.result("envelope/depth-" + n, Wire.integer(observed), true);
        }
        Tree[] children = {empty()}; Tree cycle = new TreeBranch(children); children[0] = cycle;
        Throwable failure = Wire.reject(IllegalArgumentException.class, () -> Api.envelope(wrap(cycle)));
        int recovered = depth(Api.envelope(wrap(empty())).tree());
        if (recovered != 0) throw new AssertionError("failed recovery");
        Wire.rejected("envelope/cycle", failure, Wire.integer(recovered));
        Wire.finish("java", "org.leanbridge.recursive", System.getProperty("java.version"), Api.class);
    }
}
