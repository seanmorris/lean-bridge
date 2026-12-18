/** @file Check the audited PHP-Wasm nominal field without inventing additional cases. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {addZendTileCells,checkZendTileExecutions,checkZendTileFieldModel} from "../../scripts/lib/candidate-zend-tile-field.mjs";
import {callbackFinPhpWasmReview} from "./callback-fin-php-wasm-fixture.mjs";
const receiptBytes=name=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url));

test("the PHP-Wasm Fin field requires a nominal bound and every independent installed field control",()=>{
	const ledger=JSON.parse(receiptBytes("ledger")),m=new Map();
	assert.equal(addZendTileCells(m,{},receiptBytes),0);assert.equal(addZendTileCells(m,ledger,receiptBytes),2);
	const keys=["php-wasm/fin/ordinary-source/field","php-wasm/fin/reviewed-ir/field"];
	assert.deepEqual([...m.keys()],keys);
	const collision=new Map([[keys[1],true]]);assert.throws(()=>addZendTileCells(collision,ledger,receiptBytes));assert.equal(collision.size,1);
	const altered=structuredClone(ledger);altered.zendTileField.voComment++;assert.throws(()=>addZendTileCells(new Map(),altered,receiptBytes));
	const swapped=n=>receiptBytes(n==="zend-callback-fin"?"zend-callback-subtype":n);
	assert.throws(()=>addZendTileCells(new Map(),ledger,swapped));
	const rows=JSON.parse(receiptBytes("zend-callback-fin")).routes["ordinary-source"].trials.first.clients["php-wasm"].rows[1].executions;
	checkZendTileExecutions(rows);
	const probes=r=>r[0].observation.probes;
	const changes=[
		r=>r.pop()
		, r=>r[0].at=r[1].at
		, r=>probes(r).find(p=>p.control==="mixed-closure-input-refusal").outcome="accepted"
		, r=>probes(r).splice(probes(r).findIndex(p=>p.control==="mixed-closure-input-recovery"),1)
	];
	for(const change of changes)
	{
		const bad=structuredClone(rows);change(bad);assert.throws(()=>checkZendTileExecutions(bad));
	}
});

test("the field verifier rejects shifted bounds and callbacks that bypass the Tile record",()=>{
	const ir=callbackFinPhpWasmReview(),tile=ir.types.find(t=>t.name==="Tile"),decls=ir.declarations.filter(d=>["tiles","tileMaker"].includes(d.name));
	const model={profile: "php-wasm-copied-v1",pointerBits: 32,bindingIr: ir
		, exports: decls.map(d=>({bindingId: d.id,name: d.id.slice(5),symbol: d.name+"_lean"}))
		, copiedGraph: {types: [{kind: tile.kind,id: tile.id,fields: tile.fields.map(({name,type})=>({name,type}))}]
			, nominalRefinements: [{id: tile.id,refinement: structuredClone(tile.source.extensions["lean-lang.org/nominal-refinements"])}]
			, exports: decls.map(d=>({bindingId: d.id,symbol: d.name,result: d.result.type}))
			, callbacks: ir.types.filter(t=>t.kind==="callback").map(t=>({id: t.id,parameters: t.callable.parameters.map(p=>p.type),result: t.callable.result.type}))}};
	assert.equal(checkZendTileFieldModel(model).bound,"5");
	const nat={kind: "primitive",name: "nat"};
	const changes=[
		g=>g.nominalRefinements[0].refinement.fields.reverse()
		, g=>g.types[0].fields.reverse()
		, g=>g.exports[0].result=nat
		, g=>g.callbacks.find(t=>t.result.id===tile.id).result=nat
	];
	for(const mutate of changes)
	{
		const bad=structuredClone(model);mutate(bad.copiedGraph);assert.throws(()=>checkZendTileFieldModel(bad));
	}
});
