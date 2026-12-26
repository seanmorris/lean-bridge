"""Run the ownership cases that depend on runtime values and cannot be decided by mypy."""
import copy
import inspect
from threading import Thread

import lean_owned_aggregates as api

check = api.input_checks
borrow = BORROW_MODE


def reject(action, status):
    try:
        action()
    except api.LeanBridgeError as error:
        assert error.status == status, (status, error.status)
    else:
        raise AssertionError("Expected ownership error")


for method in (api.retain_ticket, check.retain_ticket):
    assert tuple(inspect.signature(method).parameters) == ("TICKET_KEYWORD",)

original = api.new_ticket(42, "original")
kept = original.retain()
alias = copy.copy(original)
check.retain_ticket(TICKET_KEYWORD=original)
failures = []


def foreign_thread():
    try:
        check.retain_ticket(original)
    except api.LeanBridgeError as error:
        failures.append(error.status)


thread = Thread(target=foreign_thread)
thread.start()
thread.join()
assert failures == [5], failures
check.retain_ticket(original)
seed = api.new_ticket(7, "box")
sentinel = RuntimeError("client callback")
escaped = []
retained = []


def fail(record):
    escaped.append(record.primary)
    retained.append(record.primary.retain())
    assert api.serial(record.primary) == 7
    if not borrow:
        reject(lambda: check.echo_record(record), 1)
    raise sentinel


def pack(ticket):
    return api.Bundle(ticket, api.Some(ticket), (ticket,), (), api.Payload(-1, b"abc"))


if borrow:
    view = api.retain_ticket(TICKET_KEYWORD=original)
    child = api.retain_ticket(view)
    reject(lambda: check.transfer_ticket(view), 1)
    reject(lambda: check.mixed_ticket(view, original), 1)
    reject(lambda: api.mixed_ticket(view, original), 1)
    check.transfer_ticket(original)
    assert not alias.is_closed and api.serial(child.get()) == 42
    with api.transfer_ticket(original) as moved:
        assert original.is_closed and alias.is_closed and view.is_closed and child.is_closed
        assert api.serial(moved.get()) == api.serial(kept.get()) == 42
    reject(lambda: check.retain_ticket(child), 4)
    box = api.copy_value(pack(seed.get()))
    check.move_record(box, fail)
    assert not box.is_closed
    operation = api.move_record
else:
    for bundle in (check.bundle, api.bundle):
        reject(lambda: bundle(original, None, [alias], [], api.Payload(1, b"")), 1)
    assert not alias.is_closed and api.serial(original) == 42
    with api.retain_ticket(TICKET_KEYWORD=original) as moved:
        assert alias.is_closed and api.serial(moved) == api.serial(kept) == 42
    box = pack(seed)
    check.callback_record(box, fail)
    assert not seed.is_closed
    operation = api.callback_record

assert not escaped
try:
    operation(box, fail)
except RuntimeError as failure:
    assert failure is sentinel
else:
    raise AssertionError("Lost callback exception")
assert len(escaped) == 1 and escaped[0].is_closed
assert api.serial(retained[0]) == 7
assert (box if borrow else seed).is_closed
reject(lambda: check.echo_record(box), 4)
reject(lambda: check.retain_ticket(original), 4)
with api.new_ticket(12, "recovery") as after:
    check.retain_ticket(after)
retained[0].close()
seed.close()
kept.close()
print("ok")
