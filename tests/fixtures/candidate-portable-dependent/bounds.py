"""Run the same installed wheel with two different live bounds."""
import lean_dependentfin as api

n = 1 << 130
print(api.mirror(n + 1, n))
try:
    api.label(n, n, n, "edge")
except api.LeanBridgeError as error:
    if error.status != 1:
        raise
    print(error)
else:
    raise AssertionError("accepted the live bound")
print(api.label(n, n + 1, n, "edge"))
