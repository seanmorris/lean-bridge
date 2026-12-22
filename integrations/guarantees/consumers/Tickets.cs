using System;
using System.Threading;
using LeanBridge.OwnedAggregates;

static void Check(bool success)
{
    if (!success) throw new Exception("Ownership check failed");
}

static void Reject(Action action, int status)
{
    try { action(); }
    catch (LeanBridgeException error) when (error.Status == status) { return; }
    throw new Exception("Expected status " + status);
}

using var original = Api.NewTicket(42, "original");
using var kept = original.Retain();
InputChecks.RetainTicket(original);
Exception? threadFailure = null;
var other = new Thread(() => {
    try { InputChecks.RetainTicket(original); }
    catch (Exception error) { threadFailure = error; }
});
other.Start();
other.Join();
Check(threadFailure is LeanBridgeException { Status: 5 });
InputChecks.RetainTicket(original);
using var seed = Api.NewTicket(7, "bundle");
var sentinel = new InvalidOperationException("from callback");
int calls = 0;
Ticket? escaped = null, retained = null;

Bundle Fail(Bundle input)
{
    calls++;
    escaped = input.Primary;
    retained = escaped.Retain();
    Check(Api.Serial(escaped) == 7);
#if !BORROW
    Reject(() => InputChecks.EchoRecord(input), 1);
#endif
    throw sentinel;
}

static Bundle Pack(Ticket ticket) => new(ticket, Option<Ticket>.Some(ticket),
    [ticket], [], new Payload(-1, [1, 2, 3]));

#if BORROW
using var alias = original.Share();
using var view = Api.RetainTicket(original);
using var child = Api.RetainTicket(view);
Reject(() => InputChecks.TransferTicket(view), 1);
Reject(() => InputChecks.MixedTicket(view, original), 1);
Reject(() => Api.MixedTicket(view, original), 1);
InputChecks.TransferTicket(original);
Check(!alias.IsClosed && Api.Serial(child.Get()) == 42);
using var moved = Api.TransferTicket(original);
Check(original.IsClosed && alias.IsClosed && child.IsClosed && view.IsClosed);
Check(Api.Serial(moved.Get()) == 42 && Api.Serial(kept.Get()) == 42);
Reject(() => InputChecks.RetainTicket(child), 4);
using var bundle = Api.CopyValue(Pack(seed.Get()));
InputChecks.MoveRecord(bundle, Fail);
Check(calls == 0 && !bundle.IsClosed);
try { Api.MoveRecord(bundle, Fail); }
catch (InvalidOperationException error) when (ReferenceEquals(error, sentinel)) { Check(bundle.IsClosed); }
Reject(() => InputChecks.EchoRecord(bundle), 4);
#else
var alias = original;
Reject(() => InputChecks.Bundle(original, Option<Ticket>.None, [alias], [], new Payload(1, [])), 1);
Reject(() => Api.Bundle(original, Option<Ticket>.None, [alias], [], new Payload(1, [])), 1);
Check(!alias.IsClosed && Api.Serial(original) == 42);
using var moved = Api.RetainTicket(original);
Check(alias.IsClosed && Api.Serial(moved) == 42 && Api.Serial(kept) == 42);
var bundle = Pack(seed);
Reject(() => InputChecks.EchoRecord(bundle with { Peers = [alias] }), 4);
InputChecks.CallbackRecord(bundle, Fail);
Check(calls == 0 && !seed.IsClosed);
try { Api.CallbackRecord(bundle, Fail); }
catch (InvalidOperationException error) when (ReferenceEquals(error, sentinel)) { Check(seed.IsClosed); }
Reject(() => InputChecks.EchoRecord(bundle), 4);
#endif
Check(calls == 1 && escaped is { IsClosed: true } && retained != null);
using (retained) Check(Api.Serial(retained!) == 7);
Reject(() => InputChecks.RetainTicket(original), 4);
using var after = Api.NewTicket(12, "recovery");
InputChecks.RetainTicket(after);
