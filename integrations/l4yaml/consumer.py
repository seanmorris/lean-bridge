"""Run the installed package without Lean source or a compiler."""
import json
import sys

import lean_yaml_pilot as pilot


def normalize(text):
    result = pilot.normalize(text)
    if isinstance(result, pilot.Ok):
        return ["ok", result.value]
    if isinstance(result, pilot.Err):
        return ["error", result.value]
    raise TypeError("unexpected result type")


print(json.dumps([normalize(text) for text in json.load(sys.stdin)]))
