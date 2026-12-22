/** @file Exercise Python classes, records, and callbacks using only installed wheels. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseWheel, signatureProbe } from "./pypi.mjs";

const guide = await readFile("docs/consume/python.md", "utf8");
const snippet = title => guide.split("### " + title + "\n")[1].split("\x60\x60\x60python\n")[1].split("\x60\x60\x60")[0];
const meter = snippet("Bind a Python object that Lean calls");
const definition = meter.split("with lean_meter.bind_hosts")[0];
const cases = {
	rack: {
		title: "Pass your Python objects inside a record", folder: "record"
		, operation: "reorder", expected: /exception identity, disposal/u
		, reviewed: "Swap the two meters and add the first reading to the offset."
		, keywords: ["reuse the input record", "close()", "Workshop.reorder"]
	}
	, closures: {
		title: "Call a Lean function that remembers your Python object"
		, folder: "closures", operation: "remember"
		, reviewed: "Return a function that reads both meters and returns the first one."
		, keywords: ["host binding", "close()", "Closures.remember"]
		, expected: /disposal, foreign thread, and rebind passed/u
	}
	, meters: {
		title: "Pass your objects through a Lean task", folder: "tasks"
		, operation: "relay", expected: /callbacks, cursor and typed errors passed/u
		, reviewed: "Send the meter to your callback and return its reply."
		, keywords: ["event loop", "async with", "Workers.relay"]
	}
};

const rejection = `import lean_meter

class Wrong:
    def read(self) -> str:
        return "47"

lean_meter.bind_hosts(Box=Wrong)
`;
const limits = `import lean_meter as api

class Meter:
    reading = 0
    def read(self) -> int:
        return self.reading

with api.bind_hosts(Box=Meter):
    m = Meter()
    for m.reading, error in ((-1, OverflowError), (2**32, OverflowError), (True, TypeError)):
        try:
            api.read_level(box=m)
        except error:
            pass
        else:
            raise AssertionError(m.reading)
    m.reading = 2**32 - 1
    print(api.read_level(box=m))
`;

const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	for(const name of process.argv[4] ? [process.argv[4]] : Object.keys(cases))
	{
		assert.ok(Object.hasOwn(cases, name));
		const spec = cases[name], release = resolve(process.argv[2], route, name, "release");
		reports.push(await exerciseWheel(release, "lean-meter", async ({ test, reject }) => {
			const docs = JSON.parse(await test(signatureProbe("meter"), false));
			const help = docs[spec.operation];
			assert.equal(help.startsWith(spec.reviewed), route === "reviewed");
			for(const keyword of spec.keywords) assert.ok(help.includes(keyword), keyword);
			const member = await test("from lean_meter import Box\nprint(Box.read.__doc__)");
			assert.equal(member, "Read the current unsigned 32-bit value.");
			const example = definition + snippet(spec.title);
			assert.equal(await test(example), "");
			await reject(rejection, [/Argument "Box".*incompatible type "type\[Wrong\]"/u]);
			if(name === "closures")
			{
				assert.equal(await test(meter), "");
				assert.equal(await test(limits, false), "4294967295");
			}
			const path = "tests/fixtures/python-host-" + spec.folder + "/consumer.py";
			const client = await readFile(path, "utf8");
			const output = await test(client, false);
			assert.match(output, spec.expected);
			return {
				route, name, signatures: Object.keys(docs).length, member, help
				, binding: docs.bind_hosts, guideSha256: sha256(example)
				, rejected: "Wrong.read() -> str", path, clientSha256: sha256(client)
				, output
				, ...name === "closures" ? { meterSha256: sha256(meter), limitsSha256: sha256(limits) } : {}
			};
		}, "lean_meter"));
	}
}
console.log(JSON.stringify(reports, null, 2));
