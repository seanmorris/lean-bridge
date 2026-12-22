"""A checked copy belongs to the constructor selected by the operation."""
from lean_mutualcheckedrecords import Envelope, Some, StepMore, checked, echo_groups, first


def packet(value, mode=1):
    return Envelope(value, mode, None)


edge = packet(90)
saved = checked.FirstInput.create(INPUT_KEYWORD=edge)
assert first(INPUT_KEYWORD=edge) == 91
issue = checked.SecondInput.try_create(edge)
assert issue == checked.Issue("rejected", 0, "validation.rejected", ("value",))
try:
    checked.SecondInput.call(saved)
except TypeError:
    pass
else:
    raise AssertionError("The wrong constructor accepted a saved value")
assert saved.call() == saved.call() == 91

bad = [None, Some(packet(100))]
assert checked.GroupsInput.try_create(bad) == checked.Issue(
    "rejected", 0, "validation.rejected", (1, "value", "value"))
assert checked.FirstInput.try_create(packet(0, 2)) == checked.Issue(
    "rejected", 0, "validation.rejected")
assert checked.FirstInput.try_create(packet(1, -1)) == checked.Issue(
    "conversion", 0, path=("mode",))
assert checked.FirstInput.try_create(packet(True)) == checked.Issue(
    "conversion", 0, path=("value",))
outer = Envelope(1, 1, Some(StepMore(packet(40, 3))))
try:
    checked.FirstInput.create(outer)
except checked.ValidationError as error:
    rejected = error.issue
else:
    raise AssertionError("Expected a bound failure")

values = [None, Some(packet(40))]
expected = (None, Some(packet(42)))  # echoGroups selects plusTwo, like second.
assert echo_groups(values) == expected
snapshot = checked.EchoGroupsInput.create(values)
values[1] = None
assert snapshot.call() == snapshot.call() == expected
assert rejected == checked.Issue("rejected", 0, "validation.fin",
                                 ("next", "value", "more", "packet", "mode"), "3")
print("ok")
