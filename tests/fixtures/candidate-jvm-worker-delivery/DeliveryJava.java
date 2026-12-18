import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.lang.ref.Reference;
import java.lang.ref.WeakReference;
import java.util.function.Function;
import org.leanbridge.workshop.*;

/** A plain installed application: only generated, public Java methods. */
public final class DeliveryJava {
    public static final class Box {
        private long n;
        public RuntimeException failure;
        public final StringBuilder events=new StringBuilder();
        public Box(long n){this.n=n;}
        public long read(){events.append("read;");if(failure!=null)throw failure;return n;}
        public long getLevel(){events.append("get;");return n;}
        public void setLevel(long n){events.append("set;");this.n=n;}
        public Box identity(){return this;}
    }
    static void check(boolean x){if(!x)throw new AssertionError();}
    static <T> T get(CompletableFuture<T> f)throws Exception{return f.get(8,TimeUnit.SECONDS);}
    static Throwable reason(CompletableFuture<?> f)throws Exception{
        try{get(f);throw new AssertionError("expected rejection");}catch(ExecutionException e){return e.getCause();}
    }
    static Function<Box,Box> tracked(AtomicReference<WeakReference<Object>> witness,Function<Box,Box> f){
        var token=new Object();witness.set(new WeakReference<>(token));
        return x->{try{return f.apply(x);}finally{Reference.reachabilityFence(token);}};
    }
    public static void requireReleased(WeakReference<?> witness)throws InterruptedException{
        for(int i=0;i<160&&!witness.refersTo(null);i++){System.gc();Thread.sleep(25);}
        check(witness.refersTo(null));
    }
    public static void main(String[] args)throws Exception{
        try(var a=Api.bindHosts(Box.class);var peer=org.leanbridge.workshop_peer.Api.bindHosts(Box.class)){
            var x=a.make(5);var y=peer.make(7);x.events.setLength(0);
            check(a.update(x,19)==19&&peer.read(x)==19&&x.events.toString().equals("set;get;read;"));
            try{a.update(x,-1);throw new AssertionError("accepted u32");}catch(IllegalArgumentException expected){}
            check(x.events.toString().equals("set;get;read;"));
            var host=new IllegalArgumentException("application read failed");x.failure=host;
            try{a.read(x);throw new AssertionError("lost IO exception");}catch(RuntimeException e){check(e==host);}
            try{a.mapped(x);throw new AssertionError("missing EIO");}catch(MappedError e){check(e.payload().equals("host read failed"));}
            x.failure=null;check(a.mapped(x)==19&&a.read(x)==19);
            var typed=(RefuseError)reason(a.refuse(x));check(typed.declaration().equals("Jobs.refuse")&&typed.payload(Box.class)==x);
            check(get(a.outcome(x)) instanceof Result.Err<?,?> e&&e.error()==x);
            check(reason(a.relay(x,v->{throw host;}))==host&&get(a.recover(x,v->{throw host;}))==x);
            var release=new CompletableFuture<Box>();var entered=new CountDownLatch(1);var done=new CountDownLatch(1);
            var calls=new AtomicInteger();var terminals=new AtomicInteger();
            var witness=new AtomicReference<WeakReference<Object>>();
            var pending=a.relay(x,tracked(witness,v->{check(v==x&&calls.incrementAndGet()==1);entered.countDown();try{return release.join();}finally{done.countDown();}}));
            pending.whenComplete((v,e)->terminals.incrementAndGet());
            try{
                check(entered.await(8,TimeUnit.SECONDS)&&!pending.isDone());
                check(pending.cancel(false)&&pending.isCancelled());pending.cancel(false);
                check(get(peer.echo(y))==y&&terminals.get()==1);
            }finally{release.complete(y);}
            check(done.await(8,TimeUnit.SECONDS)&&calls.get()==1&&pending.isCancelled()&&terminals.get()==1);
            requireReleased(witness.get());
            check(get(a.echo(x))==x&&get(Api.scalar(9))==10&&get(org.leanbridge.workshop_peer.Api.scalar(9))==46);
            var fatal=new LinkageError("fatal callback");
            check(reason(a.relay(x,v->{throw fatal;}))==fatal);
            check(reason(Api.scalar(0)) instanceof IllegalStateException);
        }
        System.out.println("Java: ordered IO; typed EIO and payload; rejected, recovered and poisoned tasks; cancelled once after late completion");
    }
}
