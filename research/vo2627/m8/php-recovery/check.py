"""Validate every process, independent of its measured byte deltas."""
import json
from itertools import product
from pathlib import Path
import sys

root = Path(sys.argv[1])
keys = ("heap", "arenaUsed", "mapped", "Rss", "Anonymous")
seen = set()
for version in ("8.2.36", "8.5.10"):
    changes = {k: [] for k in keys}
    for route, order, n in product(("ordinary", "reviewed"), ("copies,views", "views,copies"), range(1, 4)):
        file = root / f"{route}-{version}-{order}-{n}.json"
        seen.add(file)
        record = json.loads(file.read_text())
        rows = record.pop("samples")
        assert record == dict(version=version, order=order, fork=version == "8.2.36", parents=513,
                              owners=0, live=0), file
        assert [r["sessions"] for r in rows] == [0, 32, 128, 256, 512]
        for row in rows:
            assert set(row) == {"sessions", *keys}
            assert all(type(row[k]) is int and row[k] >= 0 for k in keys)
            assert row["Rss"] >= row["Anonymous"] > 0 and row["heap"] > 0 and row["arenaUsed"] > 0
        for k in keys:
            changes[k].append(rows[-1][k] - rows[1][k])
    print(version, "session 512 minus 32 in bytes", {k: (min(v), max(v)) for k, v in changes.items()})
assert seen == set(root.glob("*.json"))
print("24 parents, 12,312 clean sessions, 12 fork refusals with recovery")
