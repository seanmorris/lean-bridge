/** @file Exercise ordinary integer ranges and checked Subtype rows in installed wheels. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseWheel } from "./pypi.mjs";

const guide = await readFile("docs/consume/python.md", "utf8");
const results = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const reviewed = route === "reviewed";
	for(const name of process.argv[4] ? [process.argv[4]] : ["capacity", "parties"])
	{
		assert.ok(["capacity", "parties"].includes(name));
		const seats = name === "capacity";
		const title = seats ? "Reserve seats" : "Check a table of groups";
		const snippet = guide.split("### " + title + "\n")[1].split("```python\n")[1].split("```")[0];
		const param = reviewed ? seats ? "requested_seats" : "head_count" : "group_size";
		const release = resolve(process.argv[2], route, name, "release");
		results.push(await exerciseWheel(release, name, async ({ test, reject, source, stub }) => {
			const output = await test(snippet);
			assert.equal(output, seats ? "8" : "((1,), (2, 7))");
			const client = seats ? `from lean_capacity import reserve
assert reserve(${reviewed ? "available_seats" : "seats_left"}=8, ${param}=2**32-1) == 8
for number in (-1, 2**32):
    try:
        reserve(number, 1)
    except ValueError:
        pass
    else:
        raise AssertionError("Invalid UInt32")
try:
    reserve(True, 1)
except TypeError:
    pass
else:
    raise AssertionError("Accepted a bool")
` : `from lean_parties import checked, guests
assert guests(${param}=1) == 0
assert checked.GuestsInput.create(${param}=4).call() == 3
assert checked.GuestsInput.try_create(0) == checked.Issue("rejected", 0, "validation.rejected")
sizes = [[2], [3, 0]]
assert checked.RowsInput.try_create(sizes) == checked.Issue("rejected", 0, "validation.rejected", (1, 1))
sizes[1][1] = 8
saved = checked.RowsInput.create(${reviewed ? "groups" : "bookings"}=sizes)
sizes[1][1] = 0
assert saved.call()[1][1] == 7
`;
			assert.equal(await test(client), "");
			for(const code of [source, stub])
			{
				assert.ok(code.includes(seats ? "Calling reserve — Capacity.fits" : "accepted by Parties.check"));
				if(seats) assert.ok(!code.includes("class checked:"));
			}
			if(seats) await reject("from lean_capacity import reserve\nreserve('ten', 8)", [/incompatible type "str"/u]);
			else
			{
				assert.equal(await test(snippet.replace("[3, 8]", "[3, 0]")), "Check the group at (1, 1)");
				await reject("from lean_parties import checked\nx: checked.GuestsInput = checked.RowsInput.create([])", [/Incompatible types/u]);
			}
			return { route, name, param, guideSha256: sha256(snippet), clientSha256: sha256(client), output };
		}));
	}
}
console.log(JSON.stringify(results, null, 2));
