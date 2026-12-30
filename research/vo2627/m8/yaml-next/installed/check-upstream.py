"""Run from a built L4YAML checkout. Only the checkout supplies Lean modules."""
import argparse
import json
from pathlib import Path
import subprocess

here = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument("version", choices=["original", "patched"])
args = parser.parse_args()
original = args.version == "original"


def lean(program, *inputs, code=0):
    cmd = ["lake", "env", "lean", "--run", here / program, *(here / f for f in inputs)]
    run = subprocess.run(cmd, stdout=subprocess.PIPE, text=True)
    if run.returncode != code:
        raise SystemExit(f"{program} exited with {run.returncode}, expected {code}.\n{run.stdout[:600]}")
    return run.stdout


repro = lean("../Repro.lean", code=int(original))
if not all(reader in repro for reader in ("ordinary", "indexed")):
    raise SystemExit("Missing reader output")
print(repro.strip())

source = here / "../followup"
expect = json.loads((source / "expected.json").read_text())
rows = lean("../followup/Chomp.lean", "../followup/inputs.json").splitlines()
if len(rows) != len(expect) or len(rows) != 1566:
    raise SystemExit("Unexpected scalar count")
changed = 0
for i, (line, value) in enumerate(zip(rows, expect)):
    ordinary, indexed = json.loads(line)
    if ordinary != indexed or ordinary["value"] != value:
        raise SystemExit(f"Input or reader mismatch at scalar {i}")
    changed += int(ordinary["again"] != value)
print(f"{changed} of {len(rows)} selected scalar values changed")
if changed != (495 if original else 0):
    raise SystemExit("Unexpected scalar changes")

result = lean("CheckStreams.lean", "stream-cases.json").strip()
print(result)
if result != ("36" if original else "0") + " of 48 streams changed":
    raise SystemExit("Unexpected stream changes")
