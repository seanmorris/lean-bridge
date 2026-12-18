from lean_callbacksubtypes import LeanBridgeError, call_host, with_recovery

wide = 2**130 + 7
seen = []
def invoke(reply, fallback):
    def callback(value):
        seen.append(value)
        return reply
    return call_host(with_recovery(callback, fallback))

value = invoke(wide, 1)
rejected = 0
for reply, fallback, before in [(wide, 0, 1), (0, 1, 2)]:
    try:
        invoke(reply, fallback)
    except LeanBridgeError as e:
        assert e.status == 1 and len(seen) == before
        rejected += 1
    else:
        raise AssertionError('accepted zero')
recovered = invoke(1, 1)
assert value == wide and recovered == 1 and seen == [1]*3
print('subtype', seen[0], value, rejected, recovered, len(seen), sep=',')
