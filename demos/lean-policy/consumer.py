"""Exercise the installed wheel, including snapshot reuse and disposal."""
import json
import sys

import lean_policy as api


def verify(case):
    graph = case["model"]["graph"]
    model = api.Model(
        api.Graph(graph["count"], graph["assigned"], [api.Link(**e) for e in graph["links"]]),
        [api.Rule(**rule) for rule in case["model"]["rules"]],
    )
    action, expected = case["action"], case["expected"]
    result = api.evaluate(model, action)
    prepared = api.prepare(model)
    if "error" in expected:
        assert result == prepared == api.Err(expected["error"])
        return
    assert isinstance(result, api.Ok) and isinstance(prepared, api.Ok)
    decision = result.value
    assert expected["ok"] == {
        "verdict": {"kind": decision.verdict.kind},
        "effective": list(decision.effective),
        "grants": list(decision.grants),
        "vetoes": list(decision.vetoes),
    }, case["name"]
    with prepared.value as snapshot:
        assert api.query(snapshot, action) == decision
        assert api.Ok(api.query(snapshot, 1)) == api.evaluate(model, 1)
    assert snapshot.is_closed


if not __debug__:
    raise RuntimeError("Run without -O to check expected results")
vectors = json.load(sys.stdin)
for vector in vectors:
    verify(vector)
print(f"Python: {len(vectors)} policies passed")
