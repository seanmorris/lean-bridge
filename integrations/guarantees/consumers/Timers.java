import java.math.BigInteger;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.Flow;
import org.leanbridge.timers.Api;
import org.leanbridge.timers.Unit;

public class Timers {
    public static void main(String[] args) throws Exception {
        for (var name : new String[]{"immediate", "units"})
            assert Api.class.getMethod(name, BigInteger.class).getParameters()[0].getName().equals(args[0]);
        var task = Api.immediate(BigInteger.valueOf(41)).join();
        var count = new CompletableFuture<Integer>();
        Api.units(BigInteger.TWO).subscribe(new Flow.Subscriber<Unit>() {
            int items;
            public void onSubscribe(Flow.Subscription subscription) { subscription.request(3); }
            public void onNext(Unit item) { items++; }
            public void onError(Throwable error) { count.completeExceptionally(error); }
            public void onComplete() { count.complete(items); }
        });
        try {
            Api.immediate(BigInteger.ONE.negate()).join();
            throw new AssertionError("Accepted a negative Nat");
        } catch (CompletionException error) {
            assert error.getCause() instanceof IllegalArgumentException;
        }
        var retry = Api.immediate(BigInteger.ZERO).join();
        System.out.println("task=" + task + " stream=" + count.join() + " recovered=" + retry);
    }
}
