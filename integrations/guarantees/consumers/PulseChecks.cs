using System;
using System.Threading;
using System.Threading.Tasks;
using LeanBridge.Pulse;

LeanRuntime.Run(async () =>
{
    var task = Api.Bytes(v: [1, 2]);
    if ((await task)[1] != 2 || (await task)[0] != 1)
        throw new Exception("A second await changed the result");

    using var stop = new CancellationTokenSource();
    stop.Cancel();
    try
    {
        await Api.Bytes(v: [3], cancellationToken: stop.Token);
        throw new Exception("Ignored cancellation");
    }
    catch (OperationCanceledException e) when (e.CancellationToken == stop.Token) { }

    var stream = Api.Series(fail: false, paused: false, label: "start");
    if (Api.Pulls() != 0 || Api.Closes() != 0) throw new Exception("Unexpected prefetch");
    await foreach (var item in stream)
    {
        if (!item.IsError || item.Error != "start") throw new Exception("Expected a returned error");
        break;
    }
    if (Api.Pulls() != 1 || Api.Closes() != 1) throw new Exception("Did not close after break");

    try
    {
        await foreach (var item in Api.Series(true, false, "first"))
            if (!item.IsError) throw new Exception("Expected a label");
        throw new Exception("Stream failure was lost");
    }
    catch (DeclaredError<ushort> e) when (e.Payload == 413) { }
    if (Api.Pulls() != 3 || Api.Closes() != 2) throw new Exception("Did not close after failure");
    if ((await Api.Bytes(v: [3]))[0] != 3) throw new Exception("No recovery");
});
