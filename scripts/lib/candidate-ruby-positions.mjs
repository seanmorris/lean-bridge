/** @file Locate the actual comparisons of Ruby values at each exported and callback position. */
import assert from "node:assert/strict";
import { callablePrimitives } from "../../tests/helpers/callable-fixture.mjs";

const one=items=>{assert.equal(items.length,1); return items[0];};
const direct=["parameter","result"], full=[...direct,"callback-parameter","callback-result"];
const shapes=["array","list","option","result","tuple","record","variant","alias"];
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
	const decl=n=>one(ir.declarations.filter(d=>d.name===n)), def=id=>one(ir.types.filter(t=>t.id===id));
	if(fixture==="compounds")
	{
		uses("output = API.transform(original)"); uses("same(output, API::Packet.new(");
		uses("%i[choice products rows nested].each { |field| same(actual.public_send(field), expected.public_send(field)) }");
		uses('option, result, product = %w[option result tuple].map { |kind| API.method("#{kind}_#{name}") }');
		uses("same(option.call(Some.new(a)), Some.new(normalize.call(a)))");
		uses("same(result.call(Ok.new(a)), Err.new(normalize.call(a)))"); uses("same(product.call([a, b]), [normalize.call(b), normalize.call(a)])");
		const owner={kind: "named",id: "lean:Compounds.Packet"}, d=decl("transform"), record=def(owner.id);
		assert.equal(record.kind,"record"); assert.deepEqual(d.parameters.map(p=>p.type),[owner]); assert.deepEqual(d.result.type,owner);
		return Object.entries({option: "choice",tuple: "products",result: "nested",array: "rows"}).map(([shape,field])=>{
			const f=one(record.fields.filter(x=>x.name===field)); assert.equal(f.type.kind,"apply"); assert.equal(f.type.constructor,shape);
			if(shape==="array") return {shape,field,record: owner.id,positions: ["field"]};
			const method=decl(shape+"_uint32"); assert.equal(method.parameters.length,1);
			assert.deepEqual(method.parameters[0].type,method.result.type); assert.equal(method.result.type.constructor,shape);
			return {shape,field,record: owner.id,export: method.id,positions: [...direct,"field"]};
		});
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
	const pairs=primitive ? callablePrimitives : shapes.map(s=>[s[0].toUpperCase()+s.slice(1),s]);
	return pairs.map(([name,shape])=>{
		const d=decl("call"+name); assert.equal(d.parameters.length,2);
		const [v,c]=d.parameters; assert.deepEqual(v.type,d.result.type); assert.equal(c.ownership,"borrow");
		const cb=def(c.type.id); assert.equal(cb.kind,"callback"); let expected=v.type;
		if(primitive)
		{
			assert.deepEqual(v.type,{kind: "primitive",name: shape});
			if(/^(?:u?int)(?:8|16|32|64)$/u.test(shape)) uses('cases["'+shape.replace(/\d+$/u,"")+'#{bits}".to_sym] = [');
			else if(shape==="usize" || shape==="isize") uses("cases[:"+shape+"] = cases[:");
			else uses((shape==="float64" ? "float" : shape)+": [");
		}
		else if(["alias","record","variant"].includes(shape))
		{
			assert.equal(v.type.kind,"named"); const named=def(v.type.id); assert.equal(named.kind,shape);
			if(shape==="alias")
			{ expected=named.target; assert.equal(def(expected.id).kind,"record"); }
		}
		else
		{ assert.deepEqual([v.type.kind,v.type.constructor],["apply",shape]); }
		assert.deepEqual(cb.callable.parameters.map(p=>p.type),[expected]); assert.deepEqual(cb.callable.result.type,expected);
		return {shape,export: d.id,callback: cb.id,positions: shape==="alias" ? direct : full};
	});
}
