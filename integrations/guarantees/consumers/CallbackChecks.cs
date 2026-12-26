using System;
using System.Numerics;
using System.Threading;
using LeanBridge.Callbacksubtypes;
using LeanBridge.Callbacksubtypes.Checked;

static void Check(bool ok)
{
    if (!ok) throw new Exception("Callback check failed");
}

static T Expect<T>(Action action) where T : Exception
{
    try { action(); }
    catch (T error) { return error; }
    throw new Exception("Expected " + typeof(T).Name);
}

using var nested = MakeClosureInput.Create(1).Call();
int calls = 0;
BigInteger answer = 0;
BigInteger Handler(BigInteger input)
{
    ++calls;
    Check(input == 1);
    var inner = Expect<ValidationException>(() => nested.Invoke(0));
    Check(inner.Issue is { Argument: 0, Path: [], Code: "validation.closure.argument" });
    return answer;
}

var bad = new WithRecovery<Func<BigInteger, BigInteger>, BigInteger>(Handler, 0);
Check(!CallHostInput.TryCreate(bad, out var invalid, out var issue) && invalid == null);
Check(issue is { Argument: 0, Path: ["recovery"], Code: "validation.callback.recovery" });
var refused = Expect<ValidationException>(() => Api.CallHost(bad));
Check(refused.Issue.Code == issue!.Code && calls == 0);
var good = bad with { Recovery = 1 };
var saved = CallHostInput.Create(good);
Check(calls == 0);
var failure = Expect<LeanBridgeException>(() => saved.Call());
Check(failure is { Status: 1, Issue: { Code: "validation.callback.result", Argument: 0, Path: ["result"] } });
Check(calls == 1);
answer = 2;
Check(saved.Call() == 2 && calls == 2);
var sentinel = new InvalidOperationException("from the host");
var thrown = Expect<InvalidOperationException>(() => Api.CallHost(new(_ => throw sentinel, 1)));
Check(ReferenceEquals(sentinel, thrown));
Check(Api.CallHost(good) == 2 && calls == 3);
Check(!CallHostInput.TryCreate(null!, out _, out issue) && issue.Kind == IssueKind.Conversion);
Check(!MakeClosureInput.TryCreate(-1, out _, out issue) && issue.Kind == IssueKind.Conversion);

using var container = Api.MakeContainerClosure(1);
var row = Expect<ValidationException>(() => container.Invoke([Option<BigInteger>.None, Option<BigInteger>.Some(0)])).Issue;
Check(row is { Code: "validation.closure.argument", Argument: 0, Path: [1, "value"] });
Check(container.Invoke([Option<BigInteger>.None, Option<BigInteger>.Some(1)]).IsNone);
using var mixed = Api.MakeMixedClosure(1);
var second = Expect<ValidationException>(() => mixed.Invoke(0, 0)).Issue;
Check(second is { Argument: 1, Path: [] });
Check(mixed.Invoke(0, 5) == 5);
Exception? threadFailure = null;
var other = new Thread(() => {
    try { mixed.Invoke(0, 5); }
    catch (Exception error) { threadFailure = error; }
});
other.Start();
other.Join();
Check(threadFailure is InvalidOperationException);
Check(mixed.Invoke(0, 4) == 4);
container.Dispose();
Expect<ObjectDisposedException>(() => container.Invoke([]));
Check(row.Path is [1, "value"] && nested.Invoke(3) == 3);
