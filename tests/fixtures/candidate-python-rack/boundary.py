import gc
import json
import sys
import weakref
import lean_meter as api

class Meter:
    def __init__(self, value):
        self.value, self.reads, self.failure = value, 0, None
    def read(self):
        self.reads += 1
        if self.failure is not None:
            raise self.failure
        return self.value

def refused(kind, call):
    try:
        call()
    except kind as error:
        return error
    raise AssertionError("expected " + kind.__name__)

assert "asyncio" not in sys.modules
with api.bind_hosts(Box=Meter):
    a, b = Meter(3), Meter(7)
    source = api.Rack(a, (1 << 32) - 1, b)
    swapped = api.reorder(source)
    assert swapped.primary is b and swapped.backup is a and swapped.offset == 2
    assert [a.reads, b.reads] == [1, 0]
    rejected = 0
    for value, error in [(-1, OverflowError), (1 << 32, OverflowError), (True, TypeError), ("3", TypeError)]:
        refused(error, lambda: api.reorder(api.Rack(a, value, b)))
        rejected += 1
        assert [a.reads, b.reads] == [1, 0]
    rollback_temp = Meter(44)
    rollback_held = weakref.ref(rollback_temp)
    refused(TypeError, lambda: api.reorder(api.Rack(rollback_temp, 0, object())))
    del rollback_temp
    gc.collect()
    assert rollback_held() is None, "failed late-field conversion retained its earlier host object"
    alias = api.shared(a)
    assert alias.primary is a and alias.backup is a
    failure = ValueError("preserve the application's exception")
    a.failure = failure
    assert refused(ValueError, lambda: api.weigh(alias, 0)) is failure
    a.failure = None
    assert api.weigh(alias, 5) == 8
    a.value = False
    refused(TypeError, lambda: api.weigh(alias, 0))
    a.value = 3
    assert api.weigh(alias, 1) == 4
    assert [a.reads, b.reads] == [5, 0]
    temporary = Meter(33)
    held = weakref.ref(temporary)
    kept = api.shared(temporary)
    del temporary
    gc.collect()
    assert held() is not None and kept.primary is held() and kept.backup is held()
    for record in [source, swapped, alias]:
        assert record.close() and not record.close()
        refused(RuntimeError, lambda: record.primary)
assert kept.primary is held() and kept.backup is held()
assert kept.close() and not kept.close()
gc.collect()
assert held() is None
CHECKS = {"callback_type": True, "closed_records": 4, "exception_identity": True, "reads": [a.reads, b.reads], "rejected": rejected, "retained_freed": True, "rollback_freed": True, "wrapped_offset": 2}
assert "asyncio" not in sys.modules
print(json.dumps(CHECKS, sort_keys=True))
