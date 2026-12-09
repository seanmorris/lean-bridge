import java.util.concurrent.CompletableFuture
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference
import java.lang.ref.Reference
import java.lang.ref.WeakReference
import kotlinx.coroutines.*
import org.leanbridge.workshop.kotlin.Api
import org.leanbridge.workshop_peer.kotlin.Api as Peer
import org.leanbridge.workshop.MappedError
import org.leanbridge.workshop.RefuseError
import org.leanbridge.workshop.Result

private fun tracked(witness:AtomicReference<WeakReference<Any>>, f:(DeliveryJava.Box)->DeliveryJava.Box):(DeliveryJava.Box)->DeliveryJava.Box {
    val token=Any();witness.set(WeakReference(token))
    return { v->try{f(v)}finally{Reference.reachabilityFence(token)} }
}

/** Exercise the Kotlin facade and coroutine lifecycle independently of Java's CompletableFuture adapter. */
fun main() = runBlocking {
    Api.bindHosts(DeliveryJava.Box::class).use { a ->
        Peer.bindHosts(DeliveryJava.Box::class).use { peer ->
            val x=a.make(5);val y=peer.make(7);x.events.setLength(0)
            check(a.update(x,19)==19L && peer.read(x)==19L && x.events.toString()=="set;get;read;")
            try { a.update(x,-1);error("accepted u32") } catch(_:IllegalArgumentException){}
            check(x.events.toString()=="set;get;read;")
            val host=IllegalArgumentException("application read failed");x.failure=host
            try { a.read(x);error("lost IO exception") } catch(e:RuntimeException){check(e===host)}
            try { a.mapped(x);error("missing EIO") } catch(e:MappedError){check(e.payload()=="host read failed")}
            x.failure=null;check(a.mapped(x)==19L && a.read(x)==19L)
            try { a.refuse(x);error("missing typed factory failure") } catch(e:RefuseError){check(e.declaration()=="Jobs.refuse" && e.payload(DeliveryJava.Box::class.java)===x)}
            val outcome=a.outcome(x);check(outcome is Result.Err<*,*> && outcome.error()===x)
            try { a.relay(x){throw host};error("lost task failure") } catch(e:RuntimeException){check(e===host)}
            check(a.recover(x){throw host}===x)
            val release=CompletableFuture<DeliveryJava.Box>();val entered=CountDownLatch(1);val done=CountDownLatch(1)
            val calls=AtomicInteger();val terminals=AtomicInteger()
            val witness=AtomicReference<WeakReference<Any>>()
            val job=launch(Dispatchers.Default) {
                a.relay(x,tracked(witness){v->check(v===x && calls.incrementAndGet()==1);entered.countDown();try{release.join()}finally{done.countDown()}})
            }
            job.invokeOnCompletion { terminals.incrementAndGet() }
            try {
                check(entered.await(8,TimeUnit.SECONDS) && !job.isCompleted)
                withTimeout(8000){job.cancelAndJoin()};job.cancel()
                check(job.isCancelled && terminals.get()==1 && peer.echo(y)===y)
            } finally { release.complete(y) }
            check(done.await(8,TimeUnit.SECONDS) && job.isCancelled && calls.get()==1 && terminals.get()==1)
            DeliveryJava.requireReleased(witness.get())
            check(a.echo(x)===x && Api.scalar(9)==10L && Peer.scalar(9)==46L)
            val fatal=LinkageError("fatal callback")
            try { a.relay(x){throw fatal};error("fatal callback recovered") } catch(e:LinkageError){check(e===fatal)}
            try { Api.scalar(0);throw AssertionError("poisoned task completed") } catch(_:IllegalStateException){}
        }
    }
    println("Kotlin: ordered IO; typed EIO and payload; rejected, recovered and poisoned tasks; cancelled once after late completion")
}
