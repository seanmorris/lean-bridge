import json
import sys
from lean_counting import numbers, checked, counts, LeanEIOError, LeanStreamError

assert "asyncio" not in sys.modules
assert counts() == 0
rejected = 0
for value, error in [(-1, OverflowError), (True, TypeError), ("1", TypeError)]:
    try:
        next(numbers(value))
        raise AssertionError("invalid Nat reached the iterator factory")
    except error:
        rejected += 1
        assert counts() == 0
huge = (1 << 130) + 37
assert list(numbers(huge)) == [0, 1, 2]
assert counts() == 10401
try:
    next(checked(0))
    raise AssertionError("factory failure was swallowed")
except LeanEIOError as error:
    assert error.declaration == "Counting.checked" and error.payload == "factory"
cursor = checked(1)
assert next(cursor) == 0
try:
    next(cursor)
    raise AssertionError("pull failure was swallowed")
except LeanStreamError as error:
    assert error.declaration == "Counting.checked" and error.payload == "step"
assert list(cursor) == []
cursor.close()
with numbers(huge) as live:
    assert next(live) == 0
live.close()
assert list(live) == []
assert counts() == 30703
assert "asyncio" not in sys.modules
print(json.dumps({"counts": counts(), "huge_nat": huge, "rejected": rejected, "recovered": True}, sort_keys=True))
