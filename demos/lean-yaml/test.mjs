/** @file The installed package against what the original Lean functions returned, and the page's own helpers. */
import { text, typed } from "./oracle-results.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { canonical, limits, normalize, parse, parsePlain } from "./runtime.mjs";
import { displayPlain, plainDocuments } from "./plain.mjs";
import { yamlViews } from "./views/api.mjs";
import { connectYamlViews } from "./views/async.mjs";
import { serveYamlViews } from "./views/worker-service.mjs";
import { samples } from "./samples.mjs";
import { scenarios } from "./scenario.mjs";
import { countValues, errorLine, inline, outline } from "./view.mjs";

const read = name => readFile(new URL(name, import.meta.url), "utf8");
const refusal = result => result.error;

test("the wrapper carries its equality proofs, with nothing assumed", async () => {
	const wrapper = String(await read("./Yaml.lean"));
	for(const name of ["theorem run_eq", "theorem value_eq", "theorem scanAll_eq", "theorem parseText_eq"]) assert.ok(wrapper.includes(name), name);
	// The loop the exports use is the proved one, and the read-back goes through the proved parse.
	assert.ok(wrapper.includes("match Loop.run s (2 * maxTokens) with"));
	assert.ok(wrapper.includes("let s' ← value s"));
	assert.ok(wrapper.includes("match parseText text with"));
	assert.ok(!/\bsorry\b|\baxiom\b|\bunsafe\b|\bpartial\b|implemented_by|extern/u.test(wrapper));
});

test("the package matches the native wrapper on 24 documents", async () => {
	const expected = JSON.parse(await read("./expected.json"));
	const inputs = [
		...samples.flatMap(group => group.items.map(([, input]) => input))
		, ...scenarios.flatMap(scenario => scenario.variants.map(([, input]) => input))
	];
	// The page's samples, the adoption guide's documents, then three documents of tags and scalar types.
	assert.deepEqual(expected.slice(0, inputs.length).map(row => row.input), inputs);
	assert.equal(inputs.length, 21);
	assert.equal(expected.length, 24);
	// expected.json comes from a native run on L4YAML sources without the browser changes, with the
	// same two writer fixes. Compare floats by their bits.
	for(const row of expected)
	{
		assert.deepEqual(text(normalize(row.input)), row.normalize, JSON.stringify(row.input));
		assert.deepEqual(text(canonical(row.input)), row.canonical, JSON.stringify(row.input));
		assert.equal(JSON.stringify(typed(parse(row.input))), JSON.stringify(row.parse), JSON.stringify(row.input));
	}
	// A power of ten past 10^22, where multiplying instead of calling pow gives a different last bit.
	const power = expected.find(row => row.input.split("\n").includes("j: 6.02e23"));
	assert.ok(JSON.stringify(power.parse).includes('["j",{"float":"4962930089146241889"}]'));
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
	let example;
	const log = console.log;
	console.log = (...values) => printed.push(values.join(" "));
	try
	{
		const loader = JSON.stringify(new URL("runtime.mjs", import.meta.url).href);
		example = await import("data:text/javascript," + encodeURIComponent(source.replace(specifier, loader)));
	}
	finally
	{
		console.log = log;
	}
	assert.deepEqual(printed, ["Port: 8080"]);
	assert.equal(example.readPort('port: "08080"'), "08080");
	assert.throws(() => example.readPort("port: 8080"), /Quote the port/u);
	assert.throws(() => example.readPort("retries: 3"), /exactly once/u);
	assert.throws(() => example.readPort('port: "80"\nport: "81"'), /exactly once/u);
	assert.throws(() => example.readPort('port: "80"\n---\nport: "81"'), /one settings document/u);
	assert.throws(() => example.readPort("port: [80"), /unterminated/u);
	for(const line of printed.join("\n").split("\n")) assert.ok(source.includes("// " + line + "\n"), line);
});

test("an error's line is offered only when the text has that line", () => {
	assert.equal(errorLine("under-indented continuation line in L4YAML.ScalarStyle.plain scalar at line 1", "tasks: [lint, test\n"), 0);
	assert.equal(errorLine("unexpected end at line 2", "name: task\nitems: [a, b\n"), 1);
	assert.equal(errorLine("unterminated flow collection '[' at line 0", "tasks: [lint, test\n"), 0);
	assert.equal(errorLine("tab character in indentation at line 1, column 0", "tasks:\n\t- lint\n"), 1);
	assert.equal(errorLine("input has more than 4096 tokens", "a: 1\n"), null);
	assert.equal(errorLine("invalid implicit key at line 9", "a: 1\n"), null);
});

test("plain documents keep scalar keys, integers, special floats and document boundaries", () => {
	const input = "---\n__proto__: {constructor: 9007199254740993}\ntrue: [null, .nan, .inf, -.inf, -0.0]\n01: false\n---\n[one, two]\n";
	const { ok: documents } = parsePlain(input);
	assert.equal(documents.length, 2);
	const [map, array] = documents;
	assert.equal(Object.getPrototypeOf(map), null);
	assert.equal(Object.getPrototypeOf(map.__proto__), null);
	assert.equal(map.__proto__.constructor, 9007199254740993n);
	assert.deepEqual(map.true, [null, NaN, Infinity, -Infinity, -0]);
	assert.equal(map["01"], false);
	assert.deepEqual(array, ["one", "two"]);
	assert.match(displayPlain(documents), /9007199254740993n/u);
	assert.match(displayPlain(documents), /NaN, Infinity, -Infinity, -0/u);
	assert.deepEqual(parsePlain("bad: ["), parse("bad: ["));
});

test("plain conversion refuses collisions and collection keys without losing the typed result", () => {
	for(const [input, message] of [["a: 1\na: 2\n", /Duplicate/u], ["? [a, b]\n: value\n", /complex/u]])
	{
		const typedResult = parse(input);
		assert.equal(typedResult.ok[0].kind, "map");
		assert.match(parsePlain(input).error, message);
		assert.deepEqual(parse(input), typedResult);
	}
	const { ok: [keys] } = parsePlain("é: 1\ne\u0301: 2\nhasOwnProperty: 3\n");
	assert.equal(keys.é, 1n);
	assert.equal(keys["e\u0301"], 2n);
	assert.equal(keys.hasOwnProperty, 3n);
});

test("plain projection uses an explicit work stack and recovers at its depth boundary", () => {
	const nest = value => ({ kind: "seq", items: [value] });
	let value = { kind: "int", n: 3n };
	for(let i = 0; i < 1024; i++) value = nest(value);
	let result = plainDocuments({ ok: [value] }).ok[0];
	for(let i = 0; i < 1024; i++) result = result[0];
	assert.equal(result, 3n);
	assert.match(plainDocuments({ ok: [nest(value)] }).error, /limit/u);
	assert.deepEqual(parsePlain("42"), { ok: [42n] });
});

test("YAML Views recover from allocation failures and finish cleanup after a release error", () => {
	const released = [];
	const resource = id => ({
		disposed: false
		, /** Simulate a release failure after recording the cleanup attempt. */
		dispose() {
			released.push(id);
			if(id === 1) throw new Error("release failed");
		}
	});
	let next = 0;
	const views = yamlViews({
		openStream: () => ({ ok: resource(next++) })
		, child: (_, i) => {
			if(i === 1n) throw new Error("allocation failed");
			return { tag: "some", value: resource(next++) };
		}
		, snapshot: () => ({ kind: "null" })
	});
	const first = views.parse("");
	const item = first.unwrap().at(0);
	assert.throws(() => first.unwrap().at(1), /allocation failed/u);
	const second = views.parse("");
	assert.deepEqual(item.snapshot(), { kind: "null" });
	first.unwrap().at(2);
	assert.throws(() => first.dispose(), /release failed/u);
	assert.deepEqual(released, [0, 1, 3]);
	assert.throws(() => item.snapshot(), ReferenceError);
	assert.equal(first.dispose(), false);
	assert.deepEqual(second.unwrap().snapshot(), { kind: "null" });
	assert.equal(second.dispose(), true);
	assert.deepEqual(released, [0, 1, 3, 2]);
});

test("borrowed YAML reads reuse live leases, bound misses and retry failures", () => {
	let lookups = 0, releases = 0;
	const resource = () => ({ disposed: false, dispose: () => releases++ });
	const value = resource();
	const views = yamlViews({
		openStream: () => ({ ok: resource() })
		, lookup: (_, key) => {
			if(++lookups === 1) throw new Error("allocation failed");
			return { ok: key === "x" ? { tag: "some", value } : { tag: "none" } };
		}
	});
	const owner = views.parse("");
	const doc = owner.unwrap();
	const { get } = doc;
	assert.throws(() => get("x"), /allocation failed/u);
	const hit = get("x");
	assert.equal(get("x"), hit);
	assert.equal(lookups, 2);
	for(const key of ["a", "a", "b", "a"]) assert.equal(get(key), undefined);
	assert.equal(lookups, 5);
	value.disposed = true;
	assert.throws(() => get("x"), ReferenceError);
	owner.dispose();
	assert.equal(releases, 2);
	assert.throws(() => get("a"), ReferenceError);
});

test("worker borrows share one ID and cached reads need no messages", async () => {
	const resource = () => ({ disposed: false, dispose: () => true });
	const dispatch = serveYamlViews({
		kind: () => "finite"
		, size: () => 0n
		, snapshot: () => ({ kind: "float", f: { kind: "finite", f: -0 } })
		, openStream: () => ({ ok: resource() })
		, lookup: (_, key) => ({ ok: key === "x" ? { tag: "some", value: resource() } : { tag: "none" } })
		, close: () => true
	});
	const responses = [], listeners = new Map();
	const connection = connectYamlViews({
		on: (name, fn) => listeners.set(name, fn)
		, terminate: () => true
		, postMessage: request => {
			const value = dispatch(request);
			responses.push(value);
			queueMicrotask(() => listeners.get("message")({ id: request.id, value }));
		}
	});
	try
	{
		const owner = await connection.parse("");
		const [first, second] = await Promise.all([owner.get("x"), owner.get("x")]);
		assert.equal(first, second);
		assert.equal(await owner.get("x"), first);
		assert.equal(await owner.get("y"), undefined);
		assert.equal(await owner.get("y"), undefined);
		assert.deepEqual(responses, [1, 2, 2, undefined]);
		for(let i = 0; i < 3; ++i)
		{
			assert.equal(await first.kind(), "finite");
			assert.equal(await first.size(), 0);
			const copy = await first.snapshot();
			assert.equal(copy.f.f, -0);
			copy.f.f = 5;
		}
		for(const op of ["kind", "size", "snapshot"])
			await assert.rejects(first[op]({ signal: AbortSignal.abort() }), { name: "AbortError" });
		assert.equal(responses.length, 7);
		await owner.dispose();
		for(const op of ["kind", "size", "snapshot"])
			await assert.rejects(first[op](), ReferenceError);
		await assert.rejects(owner.get("x"), ReferenceError);
	}
	finally
	{ await connection.close(); }
});

test("View metadata retries failures and checks the handle even on a hit", () => {
	const resource = { disposed: false, dispose: () => true };
	let sizes = 0, kinds = 0;
	const root = yamlViews({
		openStream: () => ({ ok: resource })
		, size: () => {
			if(++sizes === 1) throw new Error("allocation failed");
			return 0n;
		}
		, kind: () => { ++kinds; return "null"; }
	}).parse("");
	const view = root.unwrap();
	assert.throws(() => view.size, /allocation failed/u);
	assert.deepEqual([view.size, view.kind, view.size, view.kind], [0, "null", 0, "null"]);
	assert.deepEqual([sizes, kinds], [2, 1]);
	resource.disposed = true;
	assert.throws(() => view.size, ReferenceError);
	assert.throws(() => view.kind, ReferenceError);
	root.dispose();
});

test("View snapshot caching is bounded and keeps mutable copies detached", () => {
	for(const [sample, cached] of [
		[{ kind: "null" }, true]
		, [{ kind: "bool", b: false }, true]
		, [{ kind: "float", f: { kind: "finite", f: -0 } }, true]
		, [{ kind: "float", f: { kind: "inf", positive: false } }, true]
		, [{ kind: "float", f: { kind: "nan" } }, true]
		, [{ kind: "int", n: -(1n << 63n) }, true]
		, [{ kind: "int", n: (1n << 63n) - 1n }, true]
		, [{ kind: "int", n: -(1n << 63n) - 1n }, false]
		, [{ kind: "int", n: 1n << 63n }, false]
		, [{ kind: "str", s: "🌍".repeat(64) }, true]
		, [{ kind: "str", s: "🌍".repeat(64) + "x" }, false]
		, [{ kind: "seq", items: [] }, false]
		, [{ kind: "map", pairs: [] }, false]
	]) {
		let calls = 0;
		const owner = yamlViews({
			openStream: () => ({ ok: { disposed: false, dispose: () => true } })
			, snapshot: () => {
				if(++calls === 1) throw new Error("snapshot failed");
				return structuredClone(sample);
			}
		}).parse("");
		const view = owner.unwrap();
		assert.throws(() => view.snapshot(), /snapshot failed/u);
		for(let i = 0; i < 3; ++i)
		{
			const copy = view.snapshot();
			assert.deepEqual(copy, sample);
			if(copy.f) copy.f.kind = "changed";
			copy.kind = "changed";
		}
		assert.equal(calls, cached ? 2 : 4);
		owner.dispose();
		assert.throws(() => view.snapshot(), ReferenceError);
	}
});
