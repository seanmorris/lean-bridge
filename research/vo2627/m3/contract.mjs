/**
 * The experimental v5 reader is separate from the released v3 and v4
 * readers. Only a successful comparison with compiler evidence admits IR.
 *
 * @file
 */
import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import { compareEvidence } from "../m2/diagnose.mjs";
import { analyzeGraph } from "../m2/graph.mjs";
import { bindingMap } from "./bindings.mjs";
import { canonical, digest, fail, orderModel } from "./common.mjs";
import { ordinaryModel } from "./ordinary.mjs";

const read = file => readFileSync(new URL(file, import.meta.url));
const schema = JSON.parse(read("binding-ir-closed.schema.json"));
const shape = new Ajv2020({ strict: true, ownProperties: true }).compile(schema);
const fixed = JSON.parse(read("../m2/evidence/inputs.json"));
const format = { schemaVersion: 5, kind: "lean-closed-copy", ownership: "copy", capabilities: [] };
const maxBytes = 4 << 20;

/**
 * Serialize the explicitly versioned grammar. Ordering of sets comes from
 * orderModel and bindingMap. Reject noncanonical bytes when reading.
 *
 * @param model - Independent review or verified closed tables.
 * @param overrides - Name selections with their expected keys.
 */
export function encode(model, overrides = [])
{
	const ir = { ...format, ...orderModel(model), bindings: bindingMap(model, overrides) };
	if(!shape(ir)) fail("schema", shape.errors[0].instancePath || "$", shape.errors[0].message);
	return canonical(ir);
}

const bounded = text => {
	if(typeof text !== "string" || Buffer.byteLength(text) > maxBytes)
		fail("byte-limit", "$", "Expected at most four MiB of canonical JSON");
	let quoted = false, depth = 0;
	for(let i = 0; i < text.length; i++)
	{
		const c = text[i];
		if(quoted && c === "\\") i++;
		else if(c === '"') quoted = !quoted;
		else if(!quoted && (c === "[" || c === "{"))
		{
			if(++depth > 128) fail("depth", "$", "Nesting exceeds 128");
		}
		else if(!quoted && (c === "]" || c === "}")) depth--;
	}
};

/**
 * Syntax and closure checks only. No public API may trust this result
 * without comparing the entire document against the compiler.
 *
 * @param bytes - Canonical UTF-8 document as text.
 */
export function parseClosed(bytes)
{
	bounded(bytes);
	let ir;
	try
	{
		ir = JSON.parse(bytes);
	}
	catch
	{
		fail("syntax", "$", "Invalid JSON");
	}
	if(!shape(ir)) fail("schema", shape.errors[0].instancePath || "$", shape.errors[0].message);
	if(bytes !== canonical(ir)) fail("canonical", "$", "Noncanonical or duplicated JSON fields");
	for(const [rows, key, name] of [
		[ir.definitions, "id", "definitions"]
		, [ir.declarations, "id", "declarations"]
		, [ir.parents, "site", "parents"]
		, [ir.bindings.types, "id", "bindings.types"]
		, [ir.bindings.functions, "id", "bindings.functions"]
		, [ir.bindings.references, "site", "bindings.references"]
	])
		for(let i = 1; i < rows.length; ++i)
			if(rows[i - 1][key] >= rows[i][key])
				fail("order", name + "[" + i + "]", "Unsorted or duplicate entry");
	const nodes = ir.definitions.map((d, i) => {
		if(digest(canonical(d.key)) !== d.id)
			fail("key", "definitions[" + i + "].key", "Application digest mismatch");
		if(d.key.arguments.length !== d.key.arity) fail("arity", "definitions[" + i + "]", "Wrong arity");
		return {
			id: d.id, flags: []
			, edges: d.edges.map(e => ({ kind: e.kind, label: e.label, to: e.to.id }))
		};
	});
	const roots = ir.declarations.flatMap(d => [...d.parameters, d.result].map(u => u.type.id));
	analyzeGraph({ nodes, roots });
	return ir;
}

/**
 * Rebuild the expected model and bindings from a pinned compiler run.
 * The independent document never chooses the export set or name policy.
 *
 * @param compiler - Compiler output and inputs read separately from a trusted run.
 * @param options - Independently authorized exports and public overrides.
 */
export function authority(compiler, options = {})
{
	const { bytes, inputs } = compiler;
	compareEvidence(fixed, inputs);
	if(digest(bytes) !== fixed.facts) fail("compiler", "inputs.facts", "Unexpected elaboration");
	const fresh = ordinaryModel(JSON.parse(bytes), options.exports);
	const encoded = encode(fresh, options.overrides);
	const expected = parseClosed(encoded);
	const verify = candidate => {
		const actual = parseClosed(candidate);
		compareEvidence(expected, actual);
		if(encoded !== candidate) fail("parity", "$", "Closed document differs");
		return actual;
	};
	return Object.freeze({ encoded, evidence: digest(canonical(fixed)), verify });
}
