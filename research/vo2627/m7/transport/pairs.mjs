/**
 * Alternate complete public calls. Collect codec counters and frame bytes
 * separately. Every accepted and rejected sample has a preserved control.
 *
 * @file
 */
import assert from "node:assert/strict";
import { digest } from "../../m3/common.mjs";

const leaf = n => ({ kind: "leaf", n: BigInt(n) });
const wrap = (count, init, step) => Array.from({ length: count }).reduce(step, init);
const tree = n => wrap(n, leaf(7), v => ({ kind: "children", xs: [v] }));
const outline = n => wrap(n, { kind: "tip", n: 7n }, v => ({ kind: "node", children: { items: [v] } }));
const nested = n => wrap(n, leaf(7), v => ({ kind: "branch", children: { pairs: [["", v]] } }));
const both = n => wrap(n, { next: { tag: "none" } }, v => ({ next: { tag: "some", value: v } }));
const width = 128;
const rows = Array.from({ length: width }, (_, i) => [i % 2 ? "x" : "", leaf(i + 1)]);
const repeated = [{ item: 1n << 2048n }, { item: 3n }];
const cases = [
	["direct array", "tree", [{ kind: "children", xs: rows.map(([, t]) => t) }]]
	, ["wrapped array", "outline", [{
		kind: "node"
		, children: { items: rows.map(([, t]) => ({ kind: "tip", n: t.n })) }
	}]]
	, ["wrapped pairs", "entries", [{ pairs: rows }]]
	, ["nested pairs", "nested", [nested(30)]]
	, ["direct recursion", "tree", [tree(40)]]
	, ["wrapped recursion", "outline", [outline(40)]]
	, ["repeated A", "repeated", repeated]
	, ["mutual Even and Odd", "both", [both(59)]]
];
const word = n => {
	const b = Buffer.alloc(4);
	b.writeUInt32LE(n);
	return b;
};
// Independent direct array of pairs. No record tag in the reference frame.
// The fixture uses scalar keys and positive one-limb leaves exclusively.
const rawPairs = Buffer.concat([
	word(rows.length)
	, ...rows.flatMap(([k, t]) => [word(k.length), Buffer.from(k), word(0), word(1), word(Number(t.n))])
]);
const id = name => "lean:Probe." + (name === "nested" ? "Nested." : "") + name;
const timed = (fn, args, expected) => {
	const start = process.hrtime.bigint();
	const value = fn(...args);
	const elapsed = Number(process.hrtime.bigint() - start);
	assert.deepEqual(value, expected);
	assert.notEqual(value, args[0]);
	return elapsed;
};


/**
 * Run both installations in alternating order with independent expectations.
 *
 * @param installed - Two admitted package instances.
 * @param table - Original dispatch authority.
 * @param modes - Starting order of the paired trials.
 */
export function compare(installed, table, modes)
{
	const evidence = [], frames = new Map();
	for(const [label, name, args] of cases)
	{
		const expected = name === "repeated" ? args : args[0];
		const samples = { preserved: [], projected: [] };
		const stats = {};
		for(const mode of modes) timed(installed[mode].api[name], args, expected);
		for(let i = 0; i < 10; ++i)
		{
			const order = i % 2 ? modes.toReversed() : modes;
			const row = {};
			for(const mode of order)
			{
				const { api, measured } = installed[mode];
				const wallNs = timed(api[name], args, expected);
				const m = measured.call(id(name), args);
				assert.deepEqual(m.value, expected);
				assert.equal(m.input.readUInt32LE(), table.version);
				assert.equal(m.input.subarray(4, 68).toString(), table.identity);
				assert.equal(m.input.readUInt32LE(68), table.roots[id(name)].op);
				assert.deepEqual(m.input.subarray(72), m.output);
				row[mode] = m;
				const record = {
					inputBytes: m.input.length, outputBytes: m.output.length
					, inputHash: digest(m.input), outputHash: digest(m.output)
					, inputVisits: m.inputVisits, outputVisits: m.outputVisits
					, inputBuffers: m.buffers, outputContainers: m.containers
					, outputFieldArrays: m.fieldArrays
				};
				if(stats[mode]) assert.deepEqual(record, stats[mode]);
				stats[mode] = record;
				samples[mode].push({ wallNs, encodeNs: m.encodeNs, decodeNs: m.decodeNs });
			}
			const a = row.preserved, b = row.projected;
			assert.deepEqual(a.input, b.input);
			assert.deepEqual(a.output, b.output);
			assert.equal(a.inputVisits, b.inputVisits);
			assert.equal(a.outputVisits, b.outputVisits);
			assert.equal(a.containers, b.containers);
			assert.equal(a.buffers, b.buffers);
			frames.set(label, a.output);
		}
		evidence.push({ label, name, stats, samples });
	}
	assert.deepEqual(frames.get("direct array"), frames.get("wrapped array"));
	assert.deepEqual(frames.get("direct recursion"), frames.get("wrapped recursion"));
	assert.deepEqual(frames.get("wrapped pairs"), rawPairs);
	const cycle = { next: { tag: "some" } };
	cycle.next.value = cycle;
	const invalid = [
		["tree", tree(64)], ["outline", outline(43)], ["nested", nested(32)]
		, ["both", both(64)], ["both", cycle], ["checked", { item: 2n, count: 0n }]
		, ["outline", { kind: "node", children: { items: [], extra: 1 } }]
		, ["entries", { pairs: [["k", leaf(-1)]] }]
		, ["entries", { pairs: [["\ud800", leaf(0)]] }]
	];
	const errors = [];
	for(const [name, value] of invalid)
	{
		const result = modes.map(mode => {
			const api = installed[mode].api;
			let failure;
			try
			{
				api[name](value);
			}
			catch(error)
			{
				failure = [error.name, error.message];
			}
			assert.ok(failure, name);
			assert.deepEqual(api.entries({ pairs: [] }), { pairs: [] });
			return failure;
		});
		assert.deepEqual(...result);
		errors.push({ name, failure: result[0] });
	}
	return { cases: evidence, errors, directPairs: digest(rawPairs) };
}
