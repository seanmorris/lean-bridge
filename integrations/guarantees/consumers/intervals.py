from inspect import signature
from lean_intervals import checked, width, widths, Interval, LeanBridgeError
from typing import assert_type

assert tuple(signature(width).parameters) == ("INTERVAL_KEYWORD",)
assert tuple(signature(checked.WidthInput.create).parameters) == ("INTERVAL_KEYWORD",)
assert width.__doc__ and "Intervals.distance" in width.__doc__
good = Interval(3, 10)
bad = Interval(10, 3)
assert width(INTERVAL_KEYWORD=good) == 7
assert checked.WidthInput.create(INTERVAL_KEYWORD=Interval(3, 3)).call() == 0
assert_type(checked.WidthInput.create(good).call(), int)
try:
    checked.WidthInput.create(bad)
except checked.ValidationError as exc:
    assert exc.status == 1
    assert exc.issue == checked.Issue("rejected", 0, "interval.reversed", ("hi",))
else:
    raise AssertionError("Accepted a reversed interval")
try:
    width(bad)
except LeanBridgeError as original:
    assert original.status == 1
else:
    raise AssertionError("Ordinary call bypassed the rule")
issue = checked.WidthsInput.try_create([[good], [good, good, bad]])
assert isinstance(issue, checked.Issue) and issue.path == (1, 2, "hi")
for wrong in [Interval(-1, 2), Interval(True, 4)]:
    assert checked.WidthInput.try_create(wrong) == checked.Issue("conversion", 0)
empty: list[Interval] = []
assert checked.WidthsInput.try_create([empty] * 1_048_577) == checked.Issue("budget", 0)
saved = checked.WidthInput.create(good)
object.__setattr__(good, "hi", 42)
assert width(good) == 39 and saved.call() == 7
