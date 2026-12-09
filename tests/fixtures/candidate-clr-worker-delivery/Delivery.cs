using System;
using System.Runtime.CompilerServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using A = LeanBridge.Workshop;
using B = LeanBridge.Peer;

// Compiled as a downstream application with ordinary PackageReferences only.
public static class DeliveryProof
{
    public sealed class Box(uint first)
    {
        private uint level = first;
        public readonly StringBuilder Events = new();
        public Exception? Failure;
        public uint Level { get { Events.Append("get;"); return level; } set { Events.Append("set;"); level = value; } }
        public Box Identity() => this;
        public uint Read() { Events.Append("read;"); if (Failure != null) throw Failure; return level; }
    }
    static void Check(bool ok, [CallerArgumentExpression("ok")] string expr = "")
    { if (!ok) throw new InvalidOperationException(expr); }
    static T Throws<T>(Action call) where T : Exception
    { try { call(); } catch (T e) { return e; } throw new Exception("Expected " + typeof(T)); }
    static async Task<T> Rejects<T>(Func<Task> call) where T : Exception
    { try { await call(); } catch (T e) { return e; } throw new Exception("Expected " + typeof(T)); }

    // Cancel from inside the admitted callback: Lean can compute a late value, but it must not be delivered.
    [MethodImpl(MethodImplOptions.NoInlining)]
    static (Task<Box>, WeakReference) Start(A.Bound<Box> bound, Box input, Box late, CancellationTokenSource stop, Action entered)
    {
        var capture = new object();
        var weak = new WeakReference(capture);
        var task = bound.Relay(input, value => {
            Check(ReferenceEquals(value, input));
            entered();
            stop.Cancel();
            GC.KeepAlive(capture);
            return late;
        }, stop.Token);
        return (task, weak);
    }
    static async Task Observe()
    {
        using var a = A.Api.BindHosts<Box>();
        using var b = B.Api.BindHosts<Box>();
        var x = a.Make(5); var y = b.Make(7); x.Events.Clear();
        Check(a.Update(x,19)==19 && b.Read(x)==19 && x.Events.ToString()=="set;get;read;");
        Throws<ArgumentNullException>(()=>a.Read(null!));
        Check(x.Events.ToString()=="set;get;read;");
        var error = new ArgumentException("application read failed"); x.Failure=error;
        Check(ReferenceEquals(Throws<ArgumentException>(()=>a.Read(x)),error));
        var mapped=Throws<A.DeclaredError<string>>(()=>a.Mapped(x));
        Check(mapped.Declaration=="Workshop.mapped" && mapped.Payload=="host read failed");
        x.Failure=null; Check(a.Mapped(x)==19 && a.Read(x)==19);
        var typed=await Rejects<A.DeclaredError<Box>>(()=>a.Reject(x));
        Check(typed.Declaration=="Workers.reject" && ReferenceEquals(typed.Payload,x));
        Check(ReferenceEquals((await a.Outcome(x)).Error,x));
        Check(ReferenceEquals(await Rejects<ArgumentException>(()=>a.Relay(x,_=>throw error)),error));
        Check(ReferenceEquals(await a.Recover(x,_=>throw error),x));
        await Rejects<ArgumentNullException>(()=>a.Recover(x,_=>null!));
        using var stop=new CancellationTokenSource(); int calls=0,terminals=0;
        var (pending,weak)=Start(a,x,y,stop,()=>++calls);
        var observed=pending.ContinueWith(t=>{Check(t.IsCanceled); Interlocked.Increment(ref terminals);},
            CancellationToken.None,TaskContinuationOptions.ExecuteSynchronously,TaskScheduler.Default);
        var cancellation=await Rejects<OperationCanceledException>(()=>pending);
        await observed;
        Check(cancellation.CancellationToken==stop.Token && calls==1 && terminals==1 && pending.IsCanceled);
        stop.Cancel(); Check(ReferenceEquals(await b.Echo(y),y));
        for(int i=0;i<64 && weak.IsAlive;++i) {
            GC.Collect(); GC.WaitForPendingFinalizers(); GC.Collect(); await Task.Yield();
        }
        Check(!weak.IsAlive && calls==1 && terminals==1 && pending.IsCanceled);
        Check(ReferenceEquals(await a.Echo(x),x) && await A.Api.Scalar(9)==10 && await B.Api.Scalar(9)==11);
        var fatal=new OutOfMemoryException("injected fatal callback");
        Check(ReferenceEquals(await Rejects<OutOfMemoryException>(()=>a.Relay(x,_=>throw fatal)),fatal));
        await Rejects<B.RuntimeUnavailableException>(()=>b.Echo(y));
    }
    public static void Main(string[] args)
    {
        if(args.Length==1 && args[0]=="delivery"){
            A.LeanRuntime.Run(Observe);
            Console.WriteLine("C#: ordered IO; typed EIO and payload; rejected, recovered and poisoned tasks; cancelled once after a late callback");
        } else InstalledWorkers.Main(args);
    }
}
