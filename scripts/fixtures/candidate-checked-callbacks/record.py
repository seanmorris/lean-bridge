from dataclasses import fields
from lean_callbackcheckedrecords import Interval, LeanBridgeError, call_host, with_recovery

wide = 2**130 + 7
seen = []
def invoke(reply):
    def callback(value):
        assert [f.name for f in fields(value)] == ['lo', 'hi']
        seen.append((value.lo, value.hi))
        return reply
    return call_host(with_recovery(callback, Interval(1, 1)))

width = invoke(Interval(wide, 2*wide))
try:
    invoke(Interval(wide, wide-1))
except LeanBridgeError:
    rejected = 1
else:
    raise AssertionError('accepted reversed interval')
recovered = invoke(Interval(wide, wide))
assert seen == [(1, 3)]*3 and width == wide and recovered == 0
print('record', *seen[0], width, rejected, recovered, len(seen), sep=',')
