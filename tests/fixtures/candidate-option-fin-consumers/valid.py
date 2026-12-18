"""Public, source-free Python application: values returned by the application."""
import lean_finreplies as api
from lean_finreplies import Some

wide = 184467440737095516170
assert api.maybe(lambda _: None) == 28
assert api.maybe(lambda _: Some(4)) == 200
seen = []
def echo(i):
    seen.append(i)
    return Some(i)
assert api.maybe(echo) == 100
assert seen == [0, 1, 2, 3]
assert api.none0(lambda _: None) == 11
assert api.wide(lambda _: Some(wide - 1)) == wide
assert api.wide(lambda _: None) == 0
assert api.twice(lambda _: Some(4), lambda x: x + 1) == 101
print("option-fin-valid:8")
