/**
 * Trial only six closed, single-field records. Logical types, recursive
 * backedges, public validation and native layout stay in the approved M4
 * package. This specialization never traverses a C pointer.
 *
 * @file
 */
import assert from "node:assert/strict";
import { canonical, digest } from "../../m3/common.mjs";

const allowed = new Map([
	["lean:Probe.TreeEntries", "pairs"], ["lean:Probe.A", "item"]
	, ["lean:Probe.Even", "next"], ["lean:Probe.Odd", "next"]
	, ["lean:Closed.T0ae97b0d616a621a3edb25bfe9d2e0729d25ee45c0d75b5d96048093480b8f15", "pairs"]
	, ["lean:Closed.Tec91617d002feba83d1745785e1ebe721c9e4f64e8cee05b9c9b4957557bacf1", "items"]
]);

/**
 * Compute a bounded physical plan from authenticated M4 metadata.
 *
 * @param input - Verified layout, logical graph, table and component contract.
 * @param mode - Preserved or specialized conversion.
 */
export function plan(input, mode)
{
	const { ir, layout, table, bundle } = input;
	assert.ok(["preserved", "projected"].includes(mode));
	const { contract } = bundle;
	const hash = value => digest(canonical(value));
	assert.equal(hash(ir), contract.ir);
	assert.equal(hash(layout), contract.layout);
	assert.equal(hash(table), bundle.table);
	assert.equal(table.identity, bundle.identity);
	assert.equal(table.version, 1);
	const steps = {};
	if(mode === "projected")
	{
		for(const [id, key] of allowed)
		{
			const binding = ir.bindings.types.find(t => t.id === id);
			const d = ir.definitions.find(row => row.id === binding.type.id);
			assert.deepEqual(d.erased, []);
			assert.equal(d.constructors.length, 1);
			assert.ok(d.constructors[0].endsWith(".mk"));
			const i = layout.graph.nodes.findIndex(n => n.ref.id === id);
			const t = table.types[i];
			assert.equal(t.kind, "record");
			assert.equal(t.fields.length, 1);
			const [[field, child]] = t.fields;
			assert.equal(field, key);
			assert.ok(["array", "option", "nat"].includes(table.types[child].kind));
			const item = layout.graph.nodes[i].fields[0];
			assert.equal(item.type, layout.graph.nodes[child].id);
			assert.equal(item.sourceName, field);
			steps[i] = { id, field, child, constructor: d.constructors[0], type: d.id };
		}
		assert.equal(Object.keys(steps).length, allowed.size);
	}
	return {
		mode, version: 1, frame: contract.scheme, component: table.identity
		, layout: contract.layout, signature: contract.signature, table: bundle.table
		, sites: steps
	};
}

/**
 * Fail closed on changed physical bytes even if the public signature agrees.
 * A new frame needs its own version, reader and negotiation.
 *
 * @param expected - Independently computed local physical receipt.
 * @param candidate - Presented bytes and version.
 */
export function negotiate(expected, candidate)
{
	assert.equal(candidate.version, 1, "unknown specialization version");
	assert.equal(candidate.frame.version, 1, "unsupported frame version");
	assert.equal(candidate.frame.transport, "vo-closed-copy-v1", "unknown frame");
	assert.equal(digest(canonical(candidate)), digest(canonical(expected)), "physical identity mismatch");
}

const edit = (source, before, after) => {
	assert.equal(source.split(before).length, 2, before);
	return source.replace(before, () => after);
};

/**
 * Only the private converter changes. A logical wrapper still consumes a
 * visit and a depth step. The inverse creates exactly its original field.
 *
 * @param source - Verified runtime module.
 * @param physical - Negotiated physical graph.
 */
export function generate(source, physical)
{
	if(physical.mode === "preserved") return source;
	const steps = Object.fromEntries(Object.entries(physical.sites).map(([i, r]) => [i, [r.field, r.child]]));
	const type = "const t = types[index];\n\t\tconst child = ";
	const encode = type + "(id, value)";
	const decode = type + "id =>";
	let code = "const transparent = " + canonical(steps) + ";\n" + source;
	code = edit(code, encode, [
		"const step = transparent[index];"
		, "if(step) {"
		, "  requireValue(++depth <= 128 && --remaining >= 0);"
		, "  v = v[step[0]];"
		, "  index = step[1];"
		, "}"
		, encode
	].join("\n\t\t"));
	return edit(code, decode, [
		"const step = transparent[index];"
		, "if(step) return { [step[0]]: read(step[1], depth + 1) };"
		, decode
	].join("\n\t\t"));
}

/**
 * Separate instrumentation module. Keep timers, counters and copies out of
 * the timed public operation. Capture stdout before limb decoding reverses it.
 *
 * @param source - Either generated converter.
 */
export function instrument(source)
{
	let code = edit(source, "const chunks = [];", "const chunks = []; const start = process.hrtime.bigint();");
	code = edit(code, "const result = spawnSync", [
		"const encodeNs = Number(process.hrtime.bigint() - start);"
		, "const input = Buffer.concat(chunks, length);"
		, "const inputVisits = 262144 - remaining;"
		, "const result = spawnSync"
	].join("\n"));
	code = edit(code, "input: Buffer.concat(chunks, length)", "input");
	code = edit(code, "const data = result.stdout;", [
		"const data = result.stdout, output = Buffer.from(data);"
		, "let containers = 0, fieldArrays = 0;"
		, "const begin = process.hrtime.bigint();"
	].join("\n"));
	code = edit(code, "const read = (index, depth) => {", [
		"const read = (index, depth) => {"
		, "if(!['nat','string'].includes(types[index].kind)) ++containers;"
	].join("\n"));
	code = edit(code, "rows => Object.fromEntries(rows.map(([key, id]) => [key, child(id)]));", [
		"rows => { fieldArrays += 1 + rows.length;"
		, "return Object.fromEntries(rows.map(([key, id]) => [key, child(id)])); };"
	].join("\n"));
	return edit(code, "return value;", [
		"const decodeNs = Number(process.hrtime.bigint() - begin);"
		, "return { input, output, value, encodeNs, decodeNs, inputVisits,"
		, "outputVisits: 262144 - remaining, buffers: chunks.length + 1, containers, fieldArrays };"
	].join("\n"));
}
