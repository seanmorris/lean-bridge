/** @file Bind candidate Python position claims to the values actually compared by public callers. */
import assert from "node:assert/strict";
import { callableCorpusPositions,compoundCorpusPositions,corpusShapes } from "./candidate-callable-positions.mjs";

/**
 * Check both Python value comparisons and reproduced Lean declaration types.
 *
 * @param fixture - Selected package test.
 * @param ir - Original wheel's binding IR.
 * @param caller - Verified candidate public caller.
 * @param values - Verified Python structured payloads.
 */
export function pythonPositionFacts(fixture,ir,caller,values="")
{
	const uses=s=>assert.ok(caller.includes(s),"Missing Python caller expression: "+s);
	uses("check(type(actual) is type(expected))");
	if(fixture==="compounds")
	{
		uses("copied = api.transform(packet)"); uses("packet = api.Packet(choice,");
		for(const field of ["choice","products","rows","nested"]) uses("same(copied."+field+",");
		for(const [method,shape] of [["option","option"],["result","result"],["product","tuple"]]) uses(method+' = getattr(api, "'+shape+'_" + name)');
		uses("same(option(Some(a)), Some(normalize(a)))"); uses("same(result(Ok(a)), Err(normalize(a)))"); uses("same(product((a, b)), (normalize(b), normalize(a)))");
		return compoundCorpusPositions(ir);
	}
	uses("def callback(item):\n            same(item, expected)\n            seen.append(item)\n            return other");
	uses("same(call(value, callback), replacement)"); uses("check(len(seen) == 2)");
	uses("same(closure(True, other), expected)"); uses("same(closure(False, other), replacement)");
	const primitive=fixture==="callables";
	if(primitive)
	{
		uses("check(len(cases) == 19)"); uses("for name, values in cases.items():"); uses("for bits in (8, 16, 32, 64):");
		uses('call = getattr(api, "call_" + name)'); uses("same(twice(value, alternating), expected)");
	}
	else
	{
		assert.equal(fixture,"structured-callables"); uses('values = runpy.run_path("python-values.py")'); uses("for shape in SHAPES:");
		assert.ok(values.includes("SHAPES = ("+corpusShapes.map(s=>JSON.stringify(s)).join(", ")+")"));
		uses('getattr(api, action + "_" + shape) for action in ("call", "twice", "make")');
		uses("value, other = payload(shape, seed), payload(shape, seed + 1)");
	}
	return callableCorpusPositions(ir,primitive,shape=>{
		if(/^(?:u?int)(?:8|16|32|64)$/u.test(shape)) uses('cases[f"'+shape.replace(/\d+$/u,"")+'{bits}"] = [');
		else if(shape==="usize" || shape==="isize") uses('cases["'+shape+'"] = cases["');
		else uses('"'+(shape==="float64" ? "float" : shape)+'": [');
	});
}
