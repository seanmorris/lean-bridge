/** @file Validate the callable and compound binding-IR positions shared by installed suites. */
import assert from "node:assert/strict";
import { callablePrimitives } from "../../tests/helpers/callable-fixture.mjs";

const one=items=>{assert.equal(items.length,1); return items[0];};
const direct=["parameter","result"], full=[...direct,"callback-parameter","callback-result"];
export const corpusShapes=["array","list","option","result","tuple","record","variant","alias"];

/**
 * Check the field type in the packet actually passed to and returned by transform.
 *
 * @param ir - Original package's binding IR.
 */
export function compoundCorpusPositions(ir)
{
	const decl=n=>one(ir.declarations.filter(d=>d.name===n)), def=id=>one(ir.types.filter(t=>t.id===id));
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

/**
 * Join observed values to their direct and callback declaration positions.
 *
 * @param ir - Original package's binding IR.
 * @param primitive - Whether these are the primitive or structured callable declarations.
 * @param checkPrimitive - Language-specific lookup for the actual public test values.
 */
export function callableCorpusPositions(ir,primitive,checkPrimitive)
{
	const decl=n=>one(ir.declarations.filter(d=>d.name===n)), def=id=>one(ir.types.filter(t=>t.id===id));
	const pairs=primitive ? callablePrimitives : corpusShapes.map(s=>[s[0].toUpperCase()+s.slice(1),s]);
	return pairs.map(([name,shape])=>{
		const d=decl("call"+name); assert.equal(d.parameters.length,2);
		const [v,c]=d.parameters; assert.deepEqual(v.type,d.result.type); assert.equal(c.ownership,"borrow");
		const cb=def(c.type.id); assert.equal(cb.kind,"callback"); let expected=v.type;
		if(primitive)
		{
			assert.deepEqual(v.type,{kind: "primitive",name: shape});
			checkPrimitive(shape);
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
