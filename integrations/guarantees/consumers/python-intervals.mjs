/** @file Run the Intervals wheel, its stubs, and the Python guide in clean clients. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseWheel } from "./pypi.mjs";

const guide = await readFile("docs/consume/python.md", "utf8");
const section = guide.split("### Check an interval before using it\n")[1].split("\n### ")[0];
const examples = section.split("```python\n").slice(1).map(text => text.split("```")[0]);
assert.equal(examples.length, 2);
const inspection = guide.split("### Read the interval theorems offline\n")[1].split("```python\n")[1].split("```")[0];
const results = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const name = route === "ordinary" ? "value" : "interval";
	const release = resolve(process.argv[2], route, "intervals/release");
	const result = await exerciseWheel(release, "intervals", async ({ test, reject, source, stub }) => {
		for(const code of [source, stub])
		{
			assert.ok(code.includes("def width(" + name + ": Interval) -> int:"));
			assert.ok(code.includes("Return the distance between the endpoints."));
			assert.ok(code.includes("Calling width — Intervals.distance"));
			for(const theorem of ["ordered", "accepts", "keeps"])
				assert.ok(code.includes("Building " + name + " with Intervals.make — Intervals." + theorem));
		}
		const output = [];
		for(const example of examples) output.push(await test(example));
		assert.deepEqual(output, ["Saved width: 7\nCurrent width: 17", "interval.reversed (0, 0, 'hi')"]);
		const client = `from inspect import signature
from lean_intervals import checked, width, widths, Interval, LeanBridgeError
from typing import assert_type

assert tuple(signature(width).parameters) == ("${name}",)
assert tuple(signature(checked.WidthInput.create).parameters) == ("${name}",)
assert width.__doc__ and "Intervals.distance" in width.__doc__
good = Interval(3, 10)
bad = Interval(10, 3)
assert width(${name}=good) == 7
assert checked.WidthInput.create(${name}=Interval(3, 3)).call() == 0
assert_type(checked.WidthInput.create(good).call(), int)
try:
    checked.WidthInput.create(bad)
except checked.ValidationError as exc:
    assert exc.status == 1
    assert exc.issue == checked.Issue("rejected", 0, "interval.reversed", ("hi",))
else:
    raise AssertionError("Accepted a reversed interval")
try:
    width(bad)
except LeanBridgeError as original:
    assert original.status == 1
else:
    raise AssertionError("Ordinary call bypassed the rule")
issue = checked.WidthsInput.try_create([[good], [good, good, bad]])
assert isinstance(issue, checked.Issue) and issue.path == (1, 2, "hi")
for wrong in [Interval(-1, 2), Interval(True, 4)]:
    assert checked.WidthInput.try_create(wrong) == checked.Issue("conversion", 0)
empty: list[Interval] = []
assert checked.WidthsInput.try_create([empty] * 1_048_577) == checked.Issue("budget", 0)
saved = checked.WidthInput.create(good)
object.__setattr__(good, "hi", 42)
assert width(good) == 39 and saved.call() == 7
`;
		assert.equal(await test(client), "");
		const forged = `from lean_intervals import checked, Interval
for wrong in (object.__new__(checked.WidthInput), checked.WidthsInput.create([[Interval(2, 5)]])):
    try:
        checked.WidthInput.call(wrong)
    except TypeError:
        pass
    else:
        raise AssertionError("Invalid snapshot")
`;
		assert.equal(await test(forged, false), "");
		await reject(`from lean_intervals import checked, width
width(arg0="invalid")
checked.WidthInput()
checked.WidthInput.create("not an interval")
`, [/Unexpected keyword argument "arg0"/u, /Missing positional argument/u, /incompatible type "str"/u]);
		return {
			route, name, guideSha256: examples.map(code => sha256(code))
			, clientSha256: sha256(client), forgedSha256: sha256(forged), output
		};
	});
	const statements = execFileSync(process.env.LEAN_BRIDGE_PYTHON ?? "/usr/bin/python3", [
		"-I", "-B", "-", resolve(release, result.archives[0].path)
	], { input: inspection, env: { PATH: "/unavailable" }, encoding: "utf8" });
	const lines = statements.trim().split("\n");
	assert.equal(lines.length, 8);
	for(const [i, [theorem, rule]] of [
		["ordered", "i.lo ≤ i.hi"], ["accepts", "↔ (lo ≤ hi)"]
		, ["keeps", "(i.lo = lo) ∧ (i.hi = hi)"]
		, ["distance", "(i.lo + Intervals.width i) = i.hi"]
	].entries()) {
		assert.ok(lines[i * 2].startsWith("Intervals." + theorem + " "));
		assert.ok(lines[i * 2].includes(rule));
		assert.equal(lines[i * 2 + 1], i % 2 ? "Axioms: ['propext']" : "Axioms: []");
	}
	results.push({ ...result, inspectionSha256: sha256(inspection), statementsSha256: sha256(statements) });
}
console.log(JSON.stringify(results, null, 2));
