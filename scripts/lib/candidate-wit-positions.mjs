/** @file Attribute Wasmtime coverage to the original linked caller, not an interface-only probe. */
import assert from "node:assert/strict";
import { callableCorpusPositions,compoundCorpusPositions,corpusShapes } from "./candidate-callable-positions.mjs";
import { directIdentityContract,directIdentityPositions } from "./candidate-callable-identity.mjs";

/**
 * Only attribute positions compared by the public Wasmtime call. In particular,
 * a transparent alias does not survive as a nominal callback argument or result.
 *
 * @param suite - Original WIT suite name.
 * @param ir - Installed binding model from this exact archive.
 * @param src - C program used to build the relocated public caller.
 */
export function witPositionFacts(suite,ir,src)
{
	const need=v=>assert.ok(src.includes(v),"Missing installed WIT operation: "+v);
	if(suite==="wit-compounds")
	{
		for(const s of ['const char *names[] = {"choice", "products", "rows", "nested"}','value output = run(name, &input); equal(&output, &expected)','expect("transform", packet(round, false), packet(round, true))','for (size_t primitive = 0; primitive < 19;', '"option-%s", type_labels[primitive]', '"result-%s", type_labels[primitive]','"tuple-%s", type_labels[primitive]','expect(name, some(sample(primitive, round)), some(sample(primitive, round)))','branch(!state, sample(primitive, round))','pair(sample(primitive, round + 1), sample(primitive, round))']) need(s);
		return {scope: compoundCorpusPositions(ir)};
	}
	const primitive=suite==="wit-callables";assert.ok(primitive || suite==="wit-structured-callables");
	const labels=src.match(/static const char \*labels\[\] = \{(.*?)\};/u)?.[1].split(", ").map(s=>JSON.parse(s));
	const scope=callableCorpusPositions(ir,primitive,s=>assert.ok(labels?.includes(s==="float64" ? "float" : s)));
	if(primitive)
	{
		assert.deepEqual(labels,scope.map(({shape})=>shape==="float64" ? "float" : shape));
		for(const s of ['for (size_t i = 0; i < 19; ++i)','value input = copied(sample(i, variant))','function host = create(signature)','*out = clone(&args[behavior == LAST ? count - 1 : 0])','"call-%s", labels[i]','"twice-%s", labels[i]','"make-%s", labels[i]','equal(&input.value, &result.value)','assert(callbacks == before + 3)','assert(a->kind == b->kind)','case WASMTIME_COMPONENT_ENUM: assert(a->of.enumeration.size == b->of.enumeration.size','equal(&alternative.value, &result.value)','ok(callables_wasmtime_function_close(session, &host)); assert(!host)','assert(identities() == baseline)']) need(s);
		const identity=directIdentityContract(ir);assert.deepEqual(identity,directIdentityPositions);return {scope,identity};
	}
	for(const shape of corpusShapes) need('{"'+shape+'", "function-');
	for(const s of ['shape < 8; ++shape','argument input = copied(shape_value(shape, round))','"call-%s", bindings[shape].shape','"twice-%s", bindings[shape].shape','"make-%s", bindings[shape].shape','*out = behavior == REPLACE ? shape_value(active_shape, active_seed) : clone(&args[0])','equal(&input.value, &output.value)','CHECK(callbacks == before + 3)','equal(&expected, &output.value)','CHECK(output.function)','expected = clone(&input.value); drop(&input)','ok(call(bindings[shape].closure, args, 3, &output))','behavior == INVALID_DEEP']) need(s);
	return {scope};
}
