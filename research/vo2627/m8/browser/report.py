"""Render the measured access batches without combining unlike workloads."""
from pathlib import Path
import json
import math
import statistics

here=Path(__file__).resolve().parent
runs=[]
for route in ("ordinary","reviewed"):
    records=json.loads((here/"evidence"/route/"page.json").read_text())
    if [r["engine"] for r in records]!=["chromium","firefox","webkit"]:
        raise ValueError("missing browser")
    for record in records:
        expected={"owners":0,"live":0,"allocations":0,"passes":388,"snapshots":7486}
        if record["route"]!=route or any(record["final"][k]!=n for k,n in expected.items()):
            raise ValueError("lifetime check")
        if len(record["rows"])!=12:
            raise ValueError("incomplete measurements")
        values={}
        for name,count in [("one",64),("all",8)]:
            rows=[r for r in record["rows"] if r["name"]==name]
            if len(rows)!=6 or any(r["count"]!=count for r in rows):
                raise ValueError("batch size")
            series={}
            for action in ("copy","snapshot","child"):
                times=[r["ms"][action]/count for r in rows]
                if not all(math.isfinite(t) and t>=0 for t in times):
                    raise ValueError("invalid elapsed time")
                series[action]=dict(median=statistics.median(times),samples=times)
            values[name]=series
        for timings in record["extra"].values():
            if len(timings)!=6 or min(timings)<0:
                raise ValueError("incomplete operation samples")
        runs.append(dict(route=route,engine=record["engine"],values=values))
print((here/"report.in.html").read_text().replace("@ROWS@",json.dumps(runs,separators=(",",":"))),end="")
