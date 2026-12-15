/** @file Validate the typed path from echo_nested to the two packet fields. */
import assert from "node:assert/strict";

/**
 * Identify the variant fields in the public Packet declarations.
 *
 * @param ir - Public binding IR for this author route.
 */
export function variantPacketFields(ir)
{
	const one=xs=>{assert.equal(xs.length,1);return xs[0];};
	const named=n=>({kind: "named",id: "lean:Variants."+n}),type=n=>one(ir.types.filter(t=>t.id===named(n).id));
	const d=one(ir.declarations.filter(d=>d.id===named("echo_nested").id)),packet=type("Packet"),nested=type("Nested"),signal=type("Signal");
	assert.deepEqual([d.parameters.map(p=>p.type),d.result.type],[[named("Nested")],named("Nested")]);
	assert.deepEqual([nested.kind,packet.kind,signal.kind],["variant","record","variant"]);
	assert.deepEqual(one(nested.cases.filter(c=>c.name==="packet")).fields.map(f=>[f.name,f.type]),[["value",named("Packet")]]);
	assert.deepEqual(signal.cases.map(c=>c.name),["idle","stopped","data","marker"]);
	const field=n=>one(packet.fields.filter(f=>f.name===n)).type;
	assert.deepEqual(field("current"),named("Signal"));assert.deepEqual(field("events"),{kind: "apply",constructor: "list",arguments: [named("Signal")]});
	return [["variant","current"],["list","events"]].map(([shape,member])=>({shape,member,position: "field",record: packet.id,declaration: d.id}));
}
