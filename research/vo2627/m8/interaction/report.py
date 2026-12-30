"""Build an offline chart of the paired React session measurements."""
import json
import sys
from pathlib import Path
from statistics import median

sys.dont_write_bytecode = True
from check import summarize, ops

base = Path(__file__).resolve().parent
data = []
for route in ["ordinary", "reviewed"]:
    for (engine, width), item in summarize(route).items():
        rows = []
        for op in ops:
            samples, shares = zip(*item[op])
            rows.append({"op":op, "ms":median(samples), "share":median(shares),
                         "samples":samples, "shares":shares})
        data.append(dict(route=route, engine=engine, width=width, rows=rows))
page = (base / "template.html").read_text().replace("@DATA@", json.dumps(data,separators=(",",":")))
print(page,end="")
