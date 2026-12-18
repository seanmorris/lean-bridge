/** @file Map exercised C/C++ values to exact binding positions, excluding unobserved Unit and transparent alias slots. */
import assert from "node:assert/strict";
import { callableCorpusPositions,compoundCorpusPositions,corpusShapes } from "./candidate-callable-positions.mjs";

/**
 * Require real invocations and comparisons in the exact installed source, not just
 * declaration names in a generated header. This function does not accept a hosted run.
 *
 * @param fixture - Candidate suite family.
 * @param ir - Binding IR from the installed package's verified model.
 * @param profile - C11 or C++20.
 * @param source - Original public caller bound to the executed binary.
 */
export function cFamilyPositionFacts(fixture,ir,profile,source)
{
	assert.ok(["c","cpp"].includes(profile)); const c=profile==="c",uses=s=>assert.ok(source.includes(s),"Missing "+profile+" caller: "+s);
	if(fixture==="compounds")
	{
		for(const k of ["option","result","tuple"]) uses((c ? "compounds_" : "api::")+k+"_uint32(");
		for(const s of c ? ["CHECK(compounds_transform(&input, &output, &error) == COMPOUNDS_STATUS_OK)","CHECK(output.choice.has_value","CHECK(output.products.fst.fst == 5","CHECK(output.rows.length == 3","CHECK(!output.nested.is_ok"]
			: ["auto copied = api::transform(packet)","CHECK(copied.choice.has_value())","CHECK(copied.products.first.first == 5","CHECK(copied.rows.size() == 3","CHECK(std::get<api::Err<std::optional<api::Nat>>>(copied.nested).value"]) uses(s);
		return compoundCorpusPositions(ir);
	}
	const primitive=fixture==="callables";
	if(!primitive)
	{
		assert.equal(fixture,"structured-callables");
		if(!c)
		{
			uses("same(call(original, identity), original)"); uses("same(input, original); ++calls; return input;");
			uses("same(call(original, [&](T input) -> T { same(input, original); return replacement; }), replacement)");
			for(const name of ["call","twice","make"]) uses("api::"+name+"_##NAME(");
		}
		for(const shape of corpusShapes)
		{
			if(!c)
			{ uses("EXERCISE("+shape+", "+(shape==="alias" ? "record" : shape)+"_value)"); continue; }
			const name=shape[0].toUpperCase()+shape.slice(1),start=source.indexOf("static void check_"+name+"(void) {");
			assert.ok(start>=0 && source.includes("check_"+name+"();")); const test=source.slice(start,source.indexOf("\n}",start));
			for(const action of ["call","twice","make"]) assert.ok(test.includes("structured_"+action+"_"+shape+"("));
			assert.match(test,/CHECK\(context\.calls == 1 && equal_\d+\(&value, &out\)\)/u);
			assert.match(test,/STRUCTURED_STATUS_INVALID_ARGUMENT/u);
		}
	}
	else if(!c)
	{
		uses("same(input, value); ++calls; return input;"); uses("same(api::call_##NAME(value, identity), value)");
		uses("same(api::twice_##NAME(value, identity), value)"); uses("same(choose.call(true, values.front()), value)");
	}
	const facts=callableCorpusPositions(ir,primitive,shape=>{
		const name=shape==="float64" ? "float" : shape;
		if(!c)
		{
			if(shape==="unit")
			{ uses("api::call_unit({}, [&](std::monostate) { ++calls; })"); uses("api::twice_unit({}, [&](std::monostate) { ++calls; })"); uses("auto choose = api::make_unit({})"); }
			else uses("EXERCISE("+name+", ");
			return;
		}
		uses("check_"+name+"();"); const start=source.indexOf("static void check_"+name+"(void) {"); assert.ok(start>=0);
		const test=source.slice(start,source.indexOf("\n}",start));
		for(const action of ["call","twice","make"]) assert.ok(test.includes("callables_"+action+"_"+name+"("));
		assert.match(test,/CALLABLES_STATUS_OK/u); assert.match(test,/CALLABLES_STATUS_INVALID_ARGUMENT/u);
		if(shape==="unit") assert.ok(test.includes("CHECK(ctx.calls == 1 && !error.code); CHECK(1)"));
		else assert.match(test,/mpz_cmp\(result,|CHECK\(result ==|CHECK\(same_|CHECK\(result\.length|memcmp\(/u);
	});
	return facts.map(f=>f.shape==="unit" ? {...f,positions: f.positions.filter(pos=>pos!=="callback-parameter")} : f);
}
