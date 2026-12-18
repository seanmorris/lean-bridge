/** @file Field evidence must follow the installed entry point to the declared member, not a similarly named nested type. */
import assert from "node:assert/strict";

const fieldCases = {
	lists: ["Lists","transform","Packet","Packet",[["list","sequences"]]]
	, compounds: ["Compounds","transform","Packet","Packet",[["option","choice"],["result","nested"],["tuple","products"]]]
	, aliases: ["Aliases","packet","PacketView","Packet",[["alias","count"]]]
	, variants: ["Variants","nested","Nested","Packet",[["variant","current"]]]
	, recursive: ["Recursive","envelope","Envelope","Envelope",[["recursive","tree"]]]
};
const only = rows=>{ assert.equal(rows.length,1); return rows[0]; };
export const npmFieldCallers={lists: "list",compounds: "compound",aliases: "alias",variants: "variant",recursive: "recursive"};

const comparisons = {
	lists: ["sequences: [[1, 2], [], [3, 4, 5]]","sequences: [[5, 4, 3], [], [2, 1]]","equal(api.transform(input), expected)"]
	, compounds: ["choice: some({ ok: [1n << 200n, undefined] })","products: [[0xffffffff","choice: some({ ok: [(1n << 200n) + 1n","products: [[0,","for(const nested of","equal(api.transform({ ...input, choice, rows: [], nested })","equal(api.transform(input), expected)"]
	, aliases: ["const packet = { count: 41","equal(api.packet(input), { ...input, count: 42 })"]
	, variants: ["for(const current of values)","const input = { kind: \"packet\", value: { ...packet, current } }","equal(api.nested(input), input)"]
	, recursive: ["const envelope = { tree: leaf, alternatives: [[tree], []]","equal(api.envelope(envelope), envelope)"]
};

/**
 * Identify the actual field inputs and output comparisons in the caller whose digest
 * is bound to Node, the browser page, React and the dedicated worker observations.
 *
 * @param pkg - Named candidate suite.
 * @param source - Caller recovered from the candidate commit.
 */
export function checkJsFieldComparisons(pkg,source)
{
	assert.ok(Object.hasOwn(comparisons,pkg));
	for(const marker of comparisons[pkg]) assert.ok(source.includes(marker),"Missing installed "+pkg+" field comparison: "+marker);
}

/**
 * Confirm the public value, record identity and actual field type in shipped metadata.
 *
 * @param pkg - Reviewed package name.
 * @param ir - Shipped binding IR.
 */
export function inspectFieldPositions(pkg,ir)
{
	assert.ok(Object.hasOwn(fieldCases,pkg));
	const [module,method,outer,record,fields] = fieldCases[pkg];
	const named = name=>({kind: "named",id: "lean:"+module+"."+name});
	const def = name=>only(ir.types.filter(t=>t.id===named(name).id));
	const decl = only(ir.declarations.filter(d=>d.id===named(method).id && d.name===method));
	assert.equal(decl.parameters.length,1); assert.deepEqual(decl.parameters[0].type,named(outer));
	assert.deepEqual(decl.result.type,named(outer)); assert.equal(decl.result.ownership,"copy");
	if(pkg==="aliases")
	{
		assert.equal(def(outer).kind,"alias"); assert.deepEqual(def(outer).target,named(record));
	}
	if(pkg==="variants")
	{
		assert.equal(def(outer).kind,"variant"); const branch = only(def(outer).cases.filter(c=>c.name==="packet"));
		assert.deepEqual(only(branch.fields.filter(f=>f.name==="value")).type,named(record));
	}
	assert.equal(def(record).kind,"record");
	return fields.map(([shape,field])=>{
		const {type} = only(def(record).fields.filter(f=>f.name===field));
		if(shape==="alias")
		{
			assert.deepEqual(type,named("Count")); assert.equal(def("Count").kind,"alias");
			assert.deepEqual(def("Count").target,named("AU32")); assert.equal(def("AU32").kind,"alias");
			assert.deepEqual(def("AU32").target,{kind: "primitive",name: "uint32"});
		}
		else if(shape==="variant")
		{
			assert.deepEqual(type,named("Signal")); assert.equal(def("Signal").kind,"variant");
			assert.ok(def("Signal").cases.some(c=>c.name==="stopped" && !c.fields.length));
			const data = only(def("Signal").cases.filter(c=>c.name==="data"));
			assert.deepEqual(data.fields.map(f=>[f.name,f.type.name]),[["count","uint32"],["label","string"]]);
		}
		else if(shape==="recursive")
		{
			assert.deepEqual(type,named("TreeAlias")); assert.equal(def("TreeAlias").kind,"alias");
			assert.deepEqual(def("TreeAlias").target,named("Tree")); assert.equal(def("Tree").kind,"variant");
			const branch = only(def("Tree").cases.filter(c=>c.name==="branch"));
			assert.deepEqual(only(branch.fields.filter(f=>f.name==="children")).type,{kind: "apply",constructor: "list",arguments: [named("Tree")]});
		}
		else
{ assert.equal(type.kind,"apply"); assert.equal(type.constructor,shape); }
		return {shape,field,method,record: named(record).id,type};
	});
}

/**
 * Compare executed downstream observations with the reviewed seven public positions.
 *
 * @param pkg - Shipped package.
 * @param result - JSON from the executed strict caller.
 */
export function checkFieldCalls(pkg,result)
{
	const [,method,,,fields] = fieldCases[pkg];
	assert.deepEqual(result,fields.map(([shape,field])=>({shape,field,method,valid: 2,rejected: true,recovered: true})));
}
