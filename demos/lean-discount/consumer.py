"""Run the common order vectors against the installed wheel."""
import json
import sys
from dataclasses import replace

import lean_discount as api


def verify(case):
    items = [
        api.Item(identifier, int(price), int(quantity), eligible)
        for identifier, price, quantity, eligible in case["items"]
    ]
    order = api.Order(case["currency"], items, int(case["discount"]))
    result = api.allocate_discount(order)
    if "error" in case:
        assert isinstance(result, api.Err) and result.value == case["error"]
        return
    assert isinstance(result, api.Ok)
    allocation = result.value
    assert allocation.currency == order.currency
    for item, line, expected in zip(items, allocation.lines, case["lines"], strict=True):
        assert (line.id, line.quantity) == (item.id, item.quantity)
        assert [str(line.discount), str(line.paid)] == expected
    assert api.validate_allocation(order, allocation)
    altered = replace(allocation, currency="XXX")
    assert not api.validate_allocation(order, altered)
    counts = {}
    checkout = api.prepare(order, allocation).value
    try:
        for identifier, count, amount, *cumulative in case["returns"]:
            request = api.ReturnRequest(identifier, counts.get(identifier, 0), int(count))
            result = api.calculate_refund(order, allocation, request)
            assert result == api.refund_prepared(checkout, request)
            if not cumulative:
                assert isinstance(result, api.Err) and result.value == amount
                continue
            returned = max(request.previous, request.target)
            assert result == api.Ok(api.Refund(returned, int(amount), int(cumulative[0])))
            counts[identifier] = returned
    finally:
        checkout.close()


if not __debug__:
    raise RuntimeError("Run without -O to check expected results")
vectors = json.load(sys.stdin)
for vector in vectors:
    verify(vector)
print(f"Python: {len(vectors)} orders passed")
