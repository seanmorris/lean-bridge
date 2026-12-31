import org.leanbridge.probe.*;
import java.math.BigInteger;

public final class JavaRead {
    static long value(Tree t) { return ((TreeLeaf)t).n().longValueExact(); }
    static long last(Tree t) { return value(((TreeChildren)t).xs()[127]); }
    static long sum(Tree t) {
        long n=0;
        for (var item:((TreeChildren)t).xs()) n+=value(item);
        return n;
    }
    public static void main(String[] args) throws Exception {
        Tree[] nodes=new Tree[128];
        for(int i=0;i<128;i++) nodes[i]=new TreeLeaf(BigInteger.valueOf(i));
        Tree tree=new TreeChildren(nodes);
        Blocks.memory("before");
        long start=Blocks.now();
        Blocks.check(sum(Api.tree(tree))==8128);
        Blocks.elapsed("first",start);
        start=Blocks.now();
        var s=Views.open();
        Blocks.elapsed("open",start);
        start=Blocks.now();
        var root=s.tree(tree);
        Blocks.elapsed("root",start);
        Blocks.memory("held");
        Blocks.series("one",127,8,()->last(Api.tree(tree)),()->last(root.snapshot()),()->{
            try(var c=root.child(127)){return value(c.snapshot());}
        });
        Blocks.series("all",8128,2,()->sum(Api.tree(tree)),()->sum(root.snapshot()),()->{
            long total=0;
            for(int i=0;i<128;i++) try(var c=root.child(i)){total+=value(c.snapshot());}
            return total;
        });
        try (var next=s.tree(new TreeLeaf(BigInteger.valueOf(256)))) {
            Blocks.series("effects",1,8,()->{root.passBack().close();return 1;},
                ()->{root.replaceElement(0,next).close();return 1;},()->{
                    try {root.child(128);return 0;}
                    catch(LeanBridgeException e){return e.status()==6?1:0;}
                });
            try(var edited=root.replaceElement(0,next)){
                Blocks.check(sum(edited.snapshot())==8384 && sum(root.snapshot())==8128);
            }
        }
        s.failAfter(0);
        try {root.snapshot();throw new AssertionError();}
        catch(LeanBridgeException e){Blocks.check(e.status()==3);}
        finally{s.failAfter(-1);}
        Blocks.check(sum(root.snapshot())==8128);
        Blocks.memory("loaded");
        start=Blocks.now();
        root.close();
        Blocks.elapsed("release",start);
        Blocks.check(s.owners()==0 && s.slots()==0 && s.passes()==56 && Views.copies()==0);
        System.out.println("final "+s.owners()+" "+s.slots()+" "+s.passes()+" "+Views.copies());
        Blocks.memory("empty");
        start=Blocks.now();
        s.close();
        Blocks.elapsed("close",start);
        Blocks.memory("after");
    }
}
