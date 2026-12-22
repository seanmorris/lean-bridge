"""Exercise the installed wheel's nested errors, lifetime, and callback count."""
import lean_callbacksubtypes as api
from lean_callbacksubtypes import checked, with_recovery


def rejects(run, code, argument, path):
    try:
        run()
    except checked.ValidationError as error:
        assert error.status == 1
        assert error.issue == checked.Issue("rejected", argument, code, path), error.issue
    else:
        raise AssertionError("Expected a Lean rejection")


calls = []


def reply(n):
    calls.append(n)
    with api.make_closure(0) as nested:
        assert nested(n) == 1
    return 0 if len(calls) == 1 else n + 1


bad = with_recovery(reply, 0)
factory = checked.CallHostInput
issue = factory.try_create(HOST_KEYWORD=bad)
assert issue == checked.Issue("rejected", 0, "validation.callback.recovery", ("recovery",))
for fn in (api.call_host, factory.create):
    rejects(lambda: fn(bad), issue.code, 0, issue.path)

ready = factory.create(HOST_KEYWORD=with_recovery(reply, 1))
assert not calls
rejects(ready.call, "validation.callback.result", 0, ("result",))
assert calls == [1]
assert ready.call() == 2 and calls == [1, 1]
sentinel = ValueError("application error")


def fail(n):
    raise sentinel


try:
    factory.create(with_recovery(fail, 1)).call()
except ValueError as error:
    assert error is sentinel
else:
    raise AssertionError("Expected original error")


async def not_sync(n):
    return n


for wrong in (reply, with_recovery(not_sync, 1), with_recovery(reply, True)):
    assert factory.try_create(wrong).kind == "conversion"
assert len(calls) == 2
for forged in (object.__new__(factory), checked.MakeClosureInput.create(5)):
    try:
        factory.call(forged)
    except TypeError:
        pass
    else:
        raise AssertionError("Forged or unrelated input")

with checked.MakeMixedClosureInput.create(0).call() as mixed:
    rejects(lambda: mixed(9, 0), "validation.closure.argument", 1, ())
    assert mixed(9, 4) == 4
assert mixed.closed
try:
    mixed(9, 4)
except RuntimeError:
    pass
else:
    raise AssertionError("Closed closure")

with checked.MakeContainerClosureInput.create(0).call() as nested:
    rejects(lambda: nested([None, api.Some(0)]), "validation.closure.argument", 0, (1, "value"))
    assert nested([api.Some(1)]) is None
print("ok")
