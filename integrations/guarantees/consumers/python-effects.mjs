/** @file Check signatures, guide examples, and delivery on installed Python wheels. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseWheel } from "./pypi.mjs";

const guide = await readFile("docs/consume/python.md", "utf8");
const cases = {
	counting: {
		folder: "python-sync-iterator"
		, clients: { "client.py": /shutdown closed the final live cursor exactly once/u }
		, examples: [["Pull from a synchronous Lean iterator", "0\n1"]]
		, operation: "numbers", reviewed: "Count from zero, stopping before three."
		, invalid: 'api.numbers(at_error="bad")'
		, error: /Argument "at_error".*expected "int"/u
		, help: { numbers: ["first next()", "Counting.numbers"], checked: ["LeanEIOError", "LeanStreamError"], units: ["LeanStreamIOError"] }
	}
	, timers: {
		folder: "python-lean-tasks"
		, clients: {
			"installed.py": /fork rejection and descriptor baseline/u
			, "streams.py": /late result and loop shutdown/u
			, "cancel_pull.py": /zero owner and selector delta/u
			, "loop_ownership.py": /"owners": 0/u
		}
		, examples: [["Await a Lean task", "42"], ["Read a Lean stream", "None"]]
		, operation: "later", reviewed: "Triple the input after a short delay."
		, invalid: 'await api.later(n="bad")', error: /Argument "n".*expected "int"/u
		, help: { later: ["asyncio.create_task", "Timers.later"], series: ["async with", "LeanEIOError", "LeanStreamError"] }
	}
	, retained: {
		folder: "python-retained-tasks"
		, clients: { "installed.py": /self-close, expiry, cancellation and descriptor baseline passed/u }
		, examples: [["Pass a callback to a Lean task", "start!!"]]
		, operation: "repeat_call"
		, reviewed: "Apply the same Python function twice, passing its first reply into the second call."
		, invalid: 'await api.repeat_call(s="ok", f=lambda s: 3)'
		, error: /Incompatible return value type.*expected "str"/u
		, help: { repeat_call: ["synchronous function for f", "event loop", "LeanTaskError", "Retained.repeatCall"] }
	}
};

const inspect = name => `import ast, inspect, json
from pathlib import Path
import lean_${name} as api

tree = ast.parse(Path(api.__file__).with_suffix(".pyi").read_text())
docs = {}
for item in tree.body:
    if not isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)):
        continue
    func = getattr(api, item.name)
    assert inspect.iscoroutinefunction(func) == isinstance(item, ast.AsyncFunctionDef)
    assert list(inspect.signature(func).parameters) == [arg.arg for arg in item.args.args]
    doc = ast.get_docstring(item, clean=False)
    assert doc and "Lean: " in doc and doc == func.__doc__, item.name
    docs[item.name] = doc
print(json.dumps(docs))
`;

const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	for(const name of process.argv[4] ? [process.argv[4]] : Object.keys(cases))
	{
		assert.ok(Object.hasOwn(cases, name));
		const spec = cases[name], release = resolve(process.argv[2], route, name, "release");
		reports.push(await exerciseWheel(release, "lean-" + name, async ({ test, reject }) => {
			const docs = JSON.parse(await test(inspect(name), false));
			for(const [operation, phrases] of Object.entries(spec.help))
				for(const phrase of phrases) assert.ok(docs[operation].includes(phrase), phrase);
			const help = docs[spec.operation];
			assert.equal(help.startsWith(spec.reviewed), route === "reviewed");
			const examples = [], clients = [];
			for(const [title, expected] of spec.examples)
			{
				const snippet = guide.split("### " + title + "\n")[1].split("\x60\x60\x60python\n")[1].split("\x60\x60\x60")[0];
				const output = await test(snippet);
				assert.equal(output, expected);
				examples.push({ title, sha256: sha256(snippet), output });
			}
			await reject("import lean_" + name + " as api\nasync def bad() -> None:\n    " + spec.invalid, [spec.error]);
			for(const [file, expected] of Object.entries(spec.clients))
			{
				const path = "tests/fixtures/" + spec.folder + "/" + file;
				const code = await readFile(path, "utf8");
				const observer = code.includes("from observe import")
					? await readFile("tests/fixtures/python-task-resources/observe.py", "utf8") : null;
				const output = await test(code, false, observer);
				assert.match(output, expected);
				clients.push({ path, sha256: sha256(code), observerSha256: observer && sha256(observer), output });
			}
			return { route, name, signatures: Object.keys(docs).length, help, examples, rejected: spec.invalid, clients };
		}, "lean_" + name));
	}
}
console.log(JSON.stringify(reports, null, 2));
