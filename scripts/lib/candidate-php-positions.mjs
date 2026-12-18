/** @file Match executed PHP comparisons to public export, callback and field positions. */
import assert from "node:assert/strict";
import { callableCorpusPositions,compoundCorpusPositions,corpusShapes } from "./candidate-callable-positions.mjs";
import { directIdentityContract,directIdentityPositions } from "./candidate-callable-identity.mjs";
import { checkPayloadFieldTypes } from "./candidate-structured-payload-fields.mjs";

/**
 * Require the value-producing and comparing path in the actual installed lexical caller.
 * A type mentioned only in a signature, nested in a container, or erased from
 * the callback type does not qualify a position.
 *
 * @param suite - Literal PHP suite name.
 * @param ir - Verified installed binding model.
 * @param source - The original weak/strict public PHP program.
 */
export function phpPositionFacts(suite,ir,source)
{
	const wasm=suite.startsWith("php-wasm-");
	if(wasm) suite=suite.replace("php-wasm-","php-");
	const need=s=>assert.ok(source.includes(s),"Missing PHP witness: "+s);
	if(wasm) need("PHP_INT_SIZE === 4");
	const loop=(kind)=>need("foreach ($cases as $"+kind+" => $values)");
	if(suite==="php-compounds")
	{
		loop("kind");
		for(const s of [wasm ? "'uint32' => array_map($big, ['0', '1', '2147483648', '4294967295'])" : "'uint32' => [","same($option(new Some($a)), new Some($normalize($a)))","same($result(new Ok($a)), new Err($normalize($a)))","same($tuple([$a, $b]), [$normalize($b), $normalize($a)])","$output = LeanCompounds\\transform($input)","same($output, new Packet($expected,","array_reverse($rows), $inside))","foreach (get_object_vars($expected) as $key => $value) same($actual->$key, $value)"]) need(s);
		return {scope: compoundCorpusPositions(ir)};
	}
	const primitive=suite==="php-callables"; assert.ok(primitive || suite==="php-structured-callables");
	loop(primitive ? "kind" : "shape");
	const positions=callableCorpusPositions(ir,primitive,shape=>{
		const php=shape==="float64" ? "float" : shape;
		if(php==="usize" || php==="isize") need("$cases['"+php+"'] = $cases['"+(php==="usize" ? "uint" : "int")+(wasm ? 32 : 64)+"']");
		else need("'"+php+"' => ");
	});
	if(primitive)
	{
		const cases=source.slice(source.indexOf("$cases = ["),source.indexOf("check(count($cases) === 19"));
		for(const {shape} of positions) assert.ok(cases.includes("'"+(shape==="float64" ? "float" : shape)+"'"));
		for(const s of ["same($call($value, function ($argument)","same($argument, $expected); $seen[] = $argument; return $other; }), $replacement)","check(count($seen) === 1)","same($twice($value, function ($argument)","$closure = $make($value)","same($closure(true, $other), $expected)","$closure->close(); $closure->close(); check($closure->isClosed())","rejects(LogicException::class, fn() => $closure(true, $other))","$expired = LeanCallables\\retain_callback","rejects(LeanBridgeError::class, fn() => $expired("+(wasm ? "w(1)" : "1")+"))"]) need(s);
		const identity=directIdentityContract(ir); assert.deepEqual(identity,directIdentityPositions); return {scope: positions,identity};
	}
	for(const shape of corpusShapes) need("'"+shape+"' => [");
	for(const s of ["$result = invoke($call, $value, function ($argument)","independent($argument, $value); gc_collect_cycles(); return $other","independent($result, $other); check($seen === 1)","independent($argument, $seen ? $other : $value)","independent(invoke($closure, true, $other), $value)","independent(invoke($closure, false, $other), $other)","$actual = get_object_vars($actual); $expected = get_object_vars($expected)","foreach ($expected as $key => $value) same($actual[$key], $value)","$record = new Payload(","$big(str_repeat('9', 100))","'record' => [$record, $otherRecord,"]) need(s);
	return {scope: positions,fields: checkPayloadFieldTypes(ir)};
}
