"""Exercise copied nominal inputs only through the installed public Python API."""
from dataclasses import FrozenInstanceError, replace
import json
import sys
import lean_nominalprimitivesubtypes as api

p = api.Packet(
    unit_value=None, bool_value=True, uint8_value=42, uint16_value=42,
    uint32_value=42, uint64_value=42, int8_value=-42, int16_value=-42,
    int32_value=-42, int64_value=-42, nat_value=42, int_value=-42,
    float32_value=1.5, float64_value=1.5, text_value='a',
    bytes_value=bytes((0, 128, 255)), char_value='a', usize_value=42,
    isize_value=-42, digit=2)
bad = (
    ('unit_value', 0, TypeError), ('bool_value', 1, TypeError),
    ('uint8_value', True, TypeError), ('uint16_value', -1, ValueError),
    ('uint32_value', 2**32, ValueError), ('uint64_value', 2**64, ValueError),
    ('int8_value', -129, ValueError), ('int16_value', 32768, ValueError),
    ('int32_value', 2**31, ValueError), ('int64_value', 2**63, ValueError),
    ('nat_value', True, TypeError), ('int_value', 1.0, TypeError),
    ('float32_value', 1, TypeError), ('float64_value', 1, TypeError),
    ('text_value', b'a', TypeError), ('bytes_value', bytearray(b'a'), TypeError),
    ('char_value', '\ud800', ValueError), ('usize_value', -1, ValueError),
    ('isize_value', 2**63, ValueError), ('digit', -1, ValueError))
recoveries = 0
for name, value, expected in bad:
    try:
        api.echo_a(replace(p, **{name: value}))
    except expected:
        pass
    else:
        raise AssertionError('accepted invalid scalar: ' + name)
    assert api.echo_a(p) == p
    recoveries += 1
try:
    api.echo_a(replace(p, nat_value=43))
except api.LeanBridgeError as error:
    prefix = 'value' if '--reviewed' in sys.argv else 'arg'
    assert error.status == 1
    assert str(error) == prefix + '0.natValue was rejected by NominalPrimitiveSubtypes.natA'
else:
    raise AssertionError('accepted false nominal predicate')
assert api.echo_a(p) == p
recoveries += 1
try:
    api.echo_a(replace(p, text_value='a' * (16 * 1024 * 1024 + 1)))
except ValueError as error:
    assert str(error) == '16 MiB Python conversion limit exceeded'
else:
    raise AssertionError('ignored conversion budget')
assert api.echo_a(p) == p
recoveries += 1
huge = replace(p, nat_value=2**130 + 2)
# Constructor A deliberately applies a stricter input policy than evenness.
# Constructor B accepts this large even input and normalizes it by adding two.
try:
    api.echo_a(huge)
except api.LeanBridgeError as error:
    assert error.status == 1
    assert str(error) == prefix + '0.natValue was rejected by NominalPrimitiveSubtypes.natA'
else:
    raise AssertionError('ignored constructor A input policy')
assert api.echo_a(p) == p
recoveries += 1
large_b = replace(huge, bool_value=False)
out = api.echo_b(large_b)
assert out is not large_b and out.nat_value == huge.nat_value + 2
assert out.bool_value is True and out.nat_value.bit_length() == 131
try:
    out.nat_value = 1
except FrozenInstanceError:
    pass
else:
    raise AssertionError('mutable copied record')
items = [api.Some(p)]
result = api.aliases(items, [])
assert items == [api.Some(p)] and result == (api.Some(p),)
assert result[0].value is not p
CHECKS = dict(typed_refusals=len(bad), constructor_refusals=2, budget_refusals=1,
              recoveries=recoveries, big_nat_bits=out.nat_value.bit_length(),
              copied=True, frozen=True, aliased_inputs_unchanged=True)
print(json.dumps(CHECKS, sort_keys=True))
