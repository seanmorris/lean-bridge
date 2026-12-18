/** @file Locate the actual comparisons of Ruby values at each exported and callback position. */
import assert from "node:assert/strict";
import { callableCorpusPositions,compoundCorpusPositions,corpusShapes as shapes } from "./candidate-callable-positions.mjs";

/**
 * Match the declared type to the invoked method and value comparisons. The
 * Ruby alias is transparent within its callback, so only direct uses count.
 *
 * @param fixture - Candidate Ruby suite.
 * @param ir - Reproduced and archive-verified binding IR.
 * @param caller - Pinned public caller whose bytes the install ran.
 * @param values - Separately authenticated structured value generator.
 */
export function rubyPositionFacts(fixture,ir,caller,values="")
{
	const uses=s=>assert.ok(caller.includes(s),"Missing Ruby caller expression: "+s);
	if(fixture==="compounds")
	{
		uses("output = API.transform(original)"); uses("same(output, API::Packet.new(");
		uses("%i[choice products rows nested].each { |field| same(actual.public_send(field), expected.public_send(field)) }");
		uses('option, result, product = %w[option result tuple].map { |kind| API.method("#{kind}_#{name}") }');
		uses("same(option.call(Some.new(a)), Some.new(normalize.call(a)))");
		uses("same(result.call(Ok.new(a)), Err.new(normalize.call(a)))"); uses("same(product.call([a, b]), [normalize.call(b), normalize.call(a)])");
		return compoundCorpusPositions(ir);
	}
	const primitive=fixture==="callables";
	if(primitive)
	{
		uses("check(cases.length == 19)"); uses("cases.each do |name, values|"); uses("[8, 16, 32, 64].each do |bits|");
		uses('result = API.public_send("call_#{name}", value) { |item| same(item, expected); seen << item; other }');
		uses("same(result, replacement)"); uses("check(seen.length == 2)");
		uses("same(closure.with { |fn| same(fn.call(true, other), expected); fn.call(false, other) }, replacement)");
	}
	else
	{
		assert.equal(fixture,"structured-callables"); uses("SHAPES = StructuredValues::SHAPES"); uses("SHAPES.each do |shape|");
		assert.ok(values.includes("SHAPES = %w["+shapes.join(" ")+"].freeze"));
		uses('%w[call twice make].map { |action| API.method("#{action}_#{shape}") }');
		uses("StructuredValues.payload(shape, n)"); uses("same(call.call(value) { |item| same(item, expected); seen << item; other }, replacement)");
		uses("same(closure.call(true, other), expected)"); uses("same(closure.call(false, other), replacement)"); uses("check(seen.length == 2)");
	}
	return callableCorpusPositions(ir,primitive,shape=>{
		if(/^(?:u?int)(?:8|16|32|64)$/u.test(shape)) uses('cases["'+shape.replace(/\d+$/u,"")+'#{bits}".to_sym] = [');
		else if(shape==="usize" || shape==="isize") uses("cases[:"+shape+"] = cases[:");
		else uses((shape==="float64" ? "float" : shape)+": [");
	});
}
