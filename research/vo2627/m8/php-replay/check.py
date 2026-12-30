"""Compare the recorded PHP shutdown experiments without fixing a crash rate."""
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
LABELS = (
    "extension, unloadable, no call",
    "extension, unloadable, session destroyed",
    "extension, nodelete, no call",
    "extension, nodelete, session destroyed",
    "FFI::cdef with a library path, session destroyed",
    "FFI client, session destroyed",
)


def count(path, route):
    data = json.loads(path.read_text())
    if (data["route"], data["php"], data["intSize"], data["threadSafe"]) != (route, "8.5.10", 8, False):
        raise ValueError(f"{path}: PHP configuration or route")
    n = data["unload"]["runsEach"]
    signals = data["unload"]["endedWithASignal"]
    if type(n) is not int or n <= 0 or set(signals) != set(LABELS):
        raise ValueError(f"{path}: incomplete shutdown experiment")
    counts = [signals[key] for key in LABELS]
    if any(type(c) is not int or not 0 <= c <= n for c in counts):
        raise ValueError(f"{path}: invalid signal count")
    if any(counts[i] for i in (2, 3, 5)):
        raise ValueError(f"{path}: a process ended with a signal while keeping the libraries loaded")
    return n, counts


def summarize(directory, replay):
    n = 0
    totals = [0] * len(LABELS)
    for route in ("ordinary", "reviewed"):
        path = directory / (route + ("-zend-php.json" if replay else "-php.json"))
        runs, counts = count(path, route)
        totals = [a + b for a, b in zip(totals, counts)]
        n += runs
    return [(totals[0] + totals[1], 2*n), (totals[2] + totals[3], 2*n), (totals[4], n), (totals[5], n)]


if __name__ == "__main__":
    baseline = summarize(HERE.parent / "php/evidence/zend", False)
    archived = summarize(HERE, True)
    if baseline != [(105, 1200), (0, 1200), (101, 600), (0, 600)]:
        raise ValueError("The initial records disagree with the comparison table")
    if archived != [(81, 400), (0, 400), (64, 200), (0, 200)]:
        raise ValueError("The archived SDK records disagree with the comparison table")
    print("Recorded shutdown results (unloadable, nodelete, direct FFI, retained FFI)", baseline, archived)
    if len(sys.argv) > 1:
        print("Fresh replay", summarize(Path(sys.argv[1]), True))
