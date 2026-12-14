import json
import sys
import threading
from pathlib import Path
import lean_journal as api

assert "asyncio" not in sys.modules
counts = [api.count(), api.bump((1 << 32) - 1), api.bump(1), api.bump(7)]
assert counts == [0, (1 << 32) - 1, 0, 7]
assert api.echo(0) == 0 and api.echo((1 << 32) - 1) == (1 << 32) - 1
rejected = 0
for value, error_type in [(-1, OverflowError), (1 << 32, OverflowError), (True, TypeError), ("3", TypeError)]:
    try:
        api.bump(value)
        raise AssertionError("invalid uint32 was accepted")
    except error_type:
        rejected += 1
        assert api.count() == 7
typed = 0
for text in ["", "a\0b 🦀"]:
    for tag, payload in [(True, api.Ok(text)), (False, api.Err(37))]:
        assert api.choose(False, tag, text) == payload
        try:
            api.choose(True, tag, text)
            raise AssertionError("declared EIO failure was returned")
        except api.LeanEIOError as error:
            assert error.declaration == "Journal.choose" and error.payload == payload
        typed += 2
for invoke, declaration in [(lambda: api.read("missing"), "Journal.read"), (lambda: api.store("missing-parent/state", "no"), "Journal.store")]:
    try:
        invoke()
        raise AssertionError("file IO failure was accepted")
    except api.LeanIOError as error:
        assert error.declaration == declaration and error.message
assert api.store("payload", "a\0b 🦀") is None
assert api.read("payload") == "a\0b 🦀"
Path("payload").unlink()
try:
    api.store("state", "\ud800")
    raise AssertionError("unpaired surrogate was accepted")
except UnicodeEncodeError:
    assert api.read("state") == "open"
wrong_thread = []
def call_on_worker():
    try:
        api.store("wrong-thread", "no")
        raise AssertionError("worker thread performed IO")
    except RuntimeError as error:
        assert not isinstance(error, api.LeanIOError)
        wrong_thread.append(True)
thread = threading.Thread(target=call_on_worker)
thread.start()
thread.join()
assert wrong_thread == [True] and not Path("wrong-thread").exists()
assert api.count() == 7
assert api.store("state", "closed") is None and api.read("state") == "closed"
assert "asyncio" not in sys.modules
print(json.dumps({"counts": counts, "rejected": rejected, "typed": typed, "io_errors": 2, "unicode_rejected": True, "wrong_thread": True, "recovered": 7}, sort_keys=True))
