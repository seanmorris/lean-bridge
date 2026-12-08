"""A failed host reply must stop the continuation, not turn into a successful none."""
import lean_finreplies as api
from lean_finreplies import Some

def rejects(call, bound):
    try:
        call()
    except api.LeanBridgeError as err:
        assert "callback result" in str(err) and f"Fin {bound} bound" in str(err), str(err)
    else:
        raise AssertionError(f"accepted an invalid Fin {bound} reply")

wide = 184467440737095516170
for value in (5, 2**200):
    seen = []
    def first(i):
        seen.append(i)
        return Some(value if i == 2 else i)
    rejects(lambda: api.maybe(first), 5)
    assert seen == [0, 1, 2]
    assert api.maybe(lambda _: Some(4)) == 200
rejects(lambda: api.none0(lambda _: Some(0)), 0)
assert api.none0(lambda _: None) == 11
for value in (wide, wide + 1):
    rejects(lambda: api.wide(lambda _: Some(value)), wide)
    assert api.wide(lambda _: Some(wide - 1)) == wide
after = []
def second(x):
    after.append(x)
    return x + 1
rejects(lambda: api.twice(lambda _: Some(5), second), 5)
assert after == []
assert api.twice(lambda _: Some(4), second) == 101 and after == [50]
print("option-fin-bounds:6-refused:6-recovered:continuation-suppressed")
