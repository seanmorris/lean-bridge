from lean_tariff_quotes import (
    TariffInput, LeanBridgeError, apply_tariff, echo_tariff, make_tariff,
    visit_application_quote, staged_quote, with_recovery,
)


def stale(status, call):
    try:
        call()
    except LeanBridgeError as error:
        assert error.status == status
    else:
        raise AssertionError("expired callable accepted")


def exercise(base):
    hits = []

    def field(n):
        hits.append(n)
        return 40 + n + len(hits)

    row = TariffInput(field)
    a, b = apply_tariff(row, 2), apply_tariff(row, 2)
    with echo_tariff(row).quote as escaped:
        stale(10, lambda: escaped(2))
    assert (a, b, hits) == (43, 44, [2, 2])

    marker = ValueError("reject")
    views = []

    def reject(q, n):
        raise marker

    def visit(q, n):
        views.extend((q, q.retain()))
        return q(n)

    with make_tariff(base).quote as source:
        try:
            visit_application_quote(source, reject, 1)
        except ValueError as error:
            assert error is marker
        else:
            raise AssertionError("lost original failure")
        incoming = visit_application_quote(source, visit, 2)
    stale(4, lambda: views[0](1))
    with views[1] as kept, make_tariff(800).quote as fallback:
        def choose(n):
            assert n == 9
            return kept
        retained = kept(3)
        staged = staged_quote(with_recovery(choose, fallback), 9, 4)
        assert [incoming, retained, staged] == [(base+n) % 2**32 for n in (2, 3, 4)]
        print(base, a, b, len(hits), incoming, retained, staged, sep=",")


for base in (0, 40, 2**32 - 2):
    exercise(base)
