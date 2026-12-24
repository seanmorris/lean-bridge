/** @file The installed package against what the original Lean functions returned, and the page's own helpers. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { canonical, limits, normalize, parse } from "./runtime.mjs";
import { samples } from "./samples.mjs";
import { scenarios } from "./scenario.mjs";
import { countValues, errorLine, inline, outline } from "./view.mjs";

const read = name => readFile(new URL(name, import.meta.url), "utf8");
const bits = value => {
	const view = new DataView(new ArrayBuffer(8));
	view.setFloat64(0, value);
	return view.getBigUint64(0).toString();
};

/**
 * Write a typed value the way expected.json records one, so the two can be compared as text.
 *
 * @param value Typed value from the package.
 */
function neutral(value)
{
	switch(value.kind)
	{
		case "null": return null;
		case "bool": return value.b;
		case "int": return { int: value.n.toString() };
		case "float": return { float: value.f.kind === "finite" ? bits(value.f.f) : value.f.kind === "nan" ? "nan" : value.f.positive ? "inf" : "-inf" };
		case "str": return value.s;
		case "seq": return value.items.map(neutral);
		case "map": return { map: value.pairs.map(([key, item]) => [neutral(key), neutral(item)]) };
		default: throw new TypeError("Unexpected kind " + value.kind);
	}
}
const text = result => Object.hasOwn(result, "ok") ? ["ok", result.ok] : ["error", result.error];
const typed = result => Object.hasOwn(result, "ok") ? ["ok", result.ok.map(neutral)] : ["error", result.error];
const refusal = result => result.error;

// This build multiplies where L4YAML calls Float.pow (stage.mjs, `tenToThe`), so a power of ten past
// 10^22 can be one unit in the last place off. expected.json holds upstream's values. Each result that
// differs is listed here with what this build returns. The test fails if the package stops returning
// it, so the entry cannot outlive the adaptation.
const adapted = [{ line: "j: 6.02e23", upstream: "4962930089146241889", thisBuild: "4962930089146241888" }];

test("the wrapper carries its equality proofs, with nothing assumed", async () => {
	const wrapper = String(await read("./Yaml.lean"));
	for(const name of ["theorem run_eq", "theorem value_eq", "theorem scanAll_eq", "theorem parseText_eq"]) assert.ok(wrapper.includes(name), name);
	// The loop the exports use is the proved one, and the read-back goes through the proved parse.
	assert.ok(wrapper.includes("match Loop.run s (2 * maxTokens) with"));
	assert.ok(wrapper.includes("let s' ← value s"));
	assert.ok(wrapper.includes("match parseText text with"));
	assert.ok(!/\bsorry\b|\baxiom\b|\bunsafe\b|\bpartial\b|implemented_by|extern/u.test(wrapper));
});

test("the package returns what the original Lean functions returned for 24 documents, except one float", async () => {
	const expected = JSON.parse(await read("./expected.json"));
	const inputs = [
		...samples.flatMap(group => group.items.map(([, input]) => input))
		, ...scenarios.flatMap(scenario => scenario.variants.map(([, input]) => input))
	];
	// The page's samples, the adoption guide's documents, then three documents of tags and scalar types.
	assert.deepEqual(expected.slice(0, inputs.length).map(row => row.input), inputs);
	assert.equal(inputs.length, 21);
	assert.equal(expected.length, 24);
	let differing = 0;
	for(const row of expected)
	{
		assert.deepEqual(text(normalize(row.input)), row.normalize, JSON.stringify(row.input));
		assert.deepEqual(text(canonical(row.input)), row.canonical, JSON.stringify(row.input));
		const known = adapted.filter(entry => row.input.split("\n").includes(entry.line));
		const wanted = known.reduce((json, entry) => {
			assert.equal(json.split(entry.upstream).length, 2, entry.line);
			return json.replace(entry.upstream, entry.thisBuild);
		}, JSON.stringify(row.parse));
		assert.equal(JSON.stringify(typed(parse(row.input))), wanted, JSON.stringify(row.input));
		differing += known.length;
	}
	assert.equal(differing, adapted.length);
	assert.equal(expected.filter(row => row.parse[0] === "ok").length, 18);
});

test("the samples the page calls refused are refused, and the others parse", () => {
	for(const { title, items } of samples)
		for(const [label, input] of items)
			assert.equal(Object.hasOwn(parse(input), "error"), title === "Refused", label);
});

test("the limits the page states are the ones in the Lean wrapper", async () => {
	const source = await read("./Yaml.lean");
	const stated = name => Number(new RegExp("^def " + name + " : Nat := (\\d+)$", "mu").exec(source)[1]);
	assert.deepEqual(limits, { bytes: stated("maxBytes"), tokens: stated("maxTokens"), depth: stated("maxDepth"), nodes: stated("maxNodes") });
});

test("each limit accepts a document at it and refuses one just past it", () => {
	const scalar = size => "a: " + "x".repeat(size - 4) + "\n";
	assert.ok(Object.hasOwn(parse(scalar(limits.bytes)), "ok"));
	assert.equal(refusal(parse(scalar(limits.bytes + 1))), "input is 262145 bytes; this package reads at most 262144");
	// A block list of n items is 2n + 4 tokens, so 2,046 items are exactly the limit.
	const most = (limits.tokens - 4) / 2;
	assert.equal(most, 2046);
	for(const call of [parse, normalize, canonical]) assert.ok(Object.hasOwn(call("- a\n".repeat(most)), "ok"));
	assert.equal(refusal(parse("- a\n".repeat(most + 1))), "input has 4098 tokens; this package reads at most 4096");
	assert.equal(refusal(parse("[" + "a,".repeat(30000) + "a]\n")), "input has more than 4096 tokens");
	// A mapping of 1,023 keys is 4,096 tokens and 2,047 values.
	const keys = count => Array.from({ length: count }, (_, i) => "k" + i + ": v\n").join("");
	for(const call of [parse, normalize, canonical]) assert.ok(Object.hasOwn(call(keys(1023)), "ok"));
	assert.equal(refusal(parse(keys(1024))), "input has 4100 tokens; this package reads at most 4096");
	const nested = depth => "[".repeat(depth) + "]".repeat(depth) + "\n";
	assert.ok(Object.hasOwn(parse(nested(limits.depth)), "ok"));
	assert.equal(refusal(parse(nested(limits.depth + 1))), "collections are nested more than 32 levels deep");
	// A sequence at its parent mapping's indentation opens one token level and two value levels.
	const mixed = levels => Array.from({ length: levels }, (_, i) => " ".repeat(2 * i) + "k:\n" + " ".repeat(2 * i) + "-\n").join("") + " ".repeat(2 * levels) + "x\n";
	assert.ok(Object.hasOwn(parse(mixed(16)), "ok"));
	assert.equal(refusal(parse(mixed(17))), "collections are nested more than 32 levels deep");
	assert.equal(refusal(parse("a: &a " + "x".repeat(100000) + "\nb: *a\nc: *a\nd: *a\n"))
		, "the stream holds 400004 bytes of text once aliases are copied; this package builds at most 262144");
	// 226 aliases of a nine-value list are 2,047 values; one more is refused before any copy is made.
	const copies = count => "base: &b [1, 2, 3, 4, 5, 6, 7, 8]\nuses:\n" + "  - *b\n".repeat(count);
	assert.ok(Object.hasOwn(parse(copies(226)), "ok"));
	assert.equal(refusal(parse(copies(227))), "the stream holds 2056 values once aliases are copied; this package builds at most 2048");
	assert.equal(refusal(parse("a: b\u0000c\n")), "input contains a NUL character");
});

test("nested aliases are measured before they are copied, and the package stays usable", () => {
	const lists = levels => "a0: &a0 [x, x, x, x, x, x, x, x, x]\n"
		+ Array.from({ length: levels }, (_, level) => `a${level + 1}: &a${level + 1} [${Array(9).fill("*a" + level).join(", ")}]\n`).join("");
	const small = parse(lists(2));
	// One mapping, three keys, and lists of 10, 91, and 820 values.
	assert.equal(small.ok.reduce((total, value) => total + countValues(value), 0), 925);
	const started = performance.now();
	assert.equal(refusal(parse(lists(8))), "the stream holds 490329064 values once aliases are copied; this package builds at most 2048");
	assert.ok(performance.now() - started < 1000);
	assert.deepEqual(normalize("a: 1\n"), { ok: "a: 1" });
});

test("a stream of several documents comes back as several values", () => {
	const stream = "---\nname: first\n---\n- 1\n- two\n";
	assert.deepEqual(typed(parse(stream)), ["ok", [{ map: [["name", "first"]] }, [{ int: "1" }, "two"]]]);
	assert.deepEqual(normalize(stream), { ok: "---\nname: first\n---\n- 1\n- two\n" });
	assert.deepEqual(parse(""), { ok: [] });
});

test("only an unquoted scalar is read as null, a boolean, or a number, and a tag decides first", () => {
	const [value] = parse("a: 1\nb: \"1\"\nc: true\nd: 'true'\ne: ~\nf: !!str 2\ng: !!int \"3\"\nh: 1.5\ni: NO\n1: key\n").ok;
	assert.deepEqual(value.pairs.map(([key, item]) => key.s + " " + item.kind)
		, ["a int", "b str", "c bool", "d str", "e null", "f str", "g int", "h float", "i str", "1 str"]);
});

test("the values view describes each kind and counts every value", () => {
	const [value] = parse("name: bridge\nport: \"8080\"\nretries: 3\nratio: .5\nlimit: .inf\nopen: true\nnone: ~\ntags: [lean, yaml]\n? [a, b]\n: pair\n").ok;
	const rows = outline(value);
	assert.equal(rows.type, "mapping");
	assert.equal(rows.size, 9);
	assert.deepEqual(rows.children.map(row => [row.label, row.type, row.text ?? row.size]), [
		["name", "string", "\"bridge\""]
		, ["port", "string", "\"8080\""]
		, ["retries", "integer", "3"]
		, ["ratio", "float", "0.5"]
		, ["limit", "float", ".inf"]
		, ["open", "boolean", "true"]
		, ["none", "null", "null"]
		, ["tags", "sequence", 2]
		, ["[\"a\", \"b\"]", "string", "\"pair\""]
	]);
	assert.equal(inline(value.pairs[7][1]), "[\"lean\", \"yaml\"]");
	assert.equal(countValues(value), 23);
});

test("a worker that fails or runs past the deadline is discarded, and the next call gets a new one", async () => {
	const { createEngine } = await import("./engine.mjs");
	const made = [];
	// The first worker behaves like a runtime whose stack overflowed: that call fails and so would every later one.
	// The second never answers. The third works.
	/** A stand-in for the browser's Worker that answers as the page's worker module would. */
	class FakeWorker
	{
		/** Record the worker and the order it was made in. */
		constructor()
		{
			this.index = made.push(this) - 1;
			this.ended = false;
			this.calls = 0;
		}

		/** End the worker, as the engine does after a failed or overdue call. */
		terminate()
		{
			this.ended = true;
		}

		/**
		 * Answer a load at once. Answer a run by the worker's place in the order: fail, stay silent, or succeed.
		 *
		 * @param data Request from the engine.
		 */
		postMessage(data)
		{
			queueMicrotask(() => {
				if(this.ended) return;
				if(data.type === "load") return this.onmessage({ data: { type: "ready", limits } });
				this.calls++;
				const message = this.calls === 1 ? "Maximum call stack size exceeded" : "Component runtime is poisoned";
				if(this.index === 0) return this.onmessage({ data: { type: "failed", id: data.id, message } });
				const result = { parse: { ok: [] } };
				if(this.index === 2) this.onmessage({ data: { type: "result", id: data.id, result, milliseconds: 1 } });
			});
		}
	}
	const real = globalThis.Worker;
	globalThis.Worker = FakeWorker;
	try
	{
		const engine = await createEngine("worker.mjs", 30);
		assert.deepEqual(engine.limits, limits);
		const failed = await engine.run("first");
		assert.deepEqual([failed.type, failed.message], ["failed", "Maximum call stack size exceeded"]);
		assert.ok(made[0].ended);
		const late = await engine.run("second");
		assert.equal(late.type, "stopped");
		assert.deepEqual([made.length, made[1].ended, made[0].calls], [2, true, 1]);
		const fine = await engine.run("third");
		assert.equal(fine.type, "result");
		assert.deepEqual([made.length, made[2].ended, made[2].calls], [3, false, 1]);
		// A worker that answered keeps serving.
		assert.equal((await engine.run("fourth")).type, "result");
		assert.deepEqual([made.length, made[2].calls], [3, 2]);
		engine.stop();
		assert.ok(made[2].ended);
	}
	finally
	{
		globalThis.Worker = real;
	}
});

test("the example on the page runs against the package and prints what its comments say", async () => {
	const source = await read("example.mjs");
	const record = JSON.parse(await read("runtime/package-info.json"));
	// A reader imports the package by name. Here the same statements run through this folder's loader.
	const specifier = JSON.stringify(record.name);
	assert.equal(source.split(specifier).length, 2);
	const printed = [];
	const log = console.log;
	console.log = (...values) => printed.push(values.join(" "));
	try
	{
		const loader = JSON.stringify(new URL("runtime.mjs", import.meta.url).href);
		await import("data:text/javascript," + encodeURIComponent(source.replace(specifier, loader)));
	}
	finally
	{
		console.log = log;
	}
	assert.deepEqual(printed, [
		"name is a str, port is a str, retries is a int, tags is a seq"
		, "name: bridge\nport: 8080\nretries: 3\ntags: [lean, yaml]"
	]);
	for(const line of printed.join("\n").split("\n")) assert.ok(source.includes("// " + line + "\n"), line);
});

test("an error's line is offered only when the text has that line", () => {
	assert.equal(errorLine("unterminated flow collection '[' at line 0", "tasks: [lint, test\n"), 0);
	assert.equal(errorLine("tab character in indentation at line 1, column 0", "tasks:\n\t- lint\n"), 1);
	assert.equal(errorLine("input has more than 4096 tokens", "a: 1\n"), null);
	assert.equal(errorLine("invalid implicit key at line 9", "a: 1\n"), null);
});
