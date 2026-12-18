import lean_structured as api

for n in (0, (1 << 130) + 7):
    seed = api.Payload("seed", [], n, None)
    other = api.Payload("other", [], n + 1, None)
    seen = []
    def replace(rows):
        assert rows[1] is None and rows[0].value.count == rows[2].value.count
        seen.append(rows[0].value.count)
        return [api.Some(other), None]
    assert api.call_nested_alias(seed, replace) == "other<none>"
    caught = []
    with api.make_nested_alias(seed) as held:
        for operation in (lambda: held([seed]), lambda: api.call_nested_alias(seed, lambda rows: [other])):
            try:
                operation()
            except TypeError as error:
                assert "Some" in str(error), error
                caught.append(type(error).__name__)
            else:
                raise AssertionError("bare payload crossed the optional boundary")
        out = held([api.Some(other), None])
        assert out[1] is None and out[2].value.count == n
        plain = api.call_nested_plain(seed, replace)
        recovered = api.call_nested_alias(seed, replace)
        assert seen == [n, n, n] and caught == ["TypeError", "TypeError"]
        print(n, out[0].value.count, len(caught), plain, recovered, sep=",")
