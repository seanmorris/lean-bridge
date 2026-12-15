/** @file A passing sibling suite, a copied type carrier, and extra runs never count as new field cases. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addContainerFieldCells} from "../../scripts/lib/candidate-container-field-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),ledger=JSON.parse(read("ledger")),hash=v=>sha256(canonicalJson(v));
test("two native suites and two Composer suites independently qualify only fourteen installed field cases",()=>{
	const m=new Map();assert.equal(addContainerFieldCells(m,ledger,read),14);
	for(const p of ["ordinary-source","reviewed-ir"])
{
		for(const host of ["c","cpp","php-native"])for(const k of ["alias","list"])assert.ok(m.has([host,k,p,"field"].join("/")));
		assert.ok(m.has("php-native/variant/"+p+"/field"));
}
	assert.throws(()=>addContainerFieldCells(m,ledger,read));
	for(const [suite,n] of [["native-aliases",4],["native-lists",4],["php-aliases",2],["php-variants",4]])
{
		const one={...ledger,containerFields: {[suite]: ledger.containerFields[suite]}};assert.equal(addContainerFieldCells(new Map(),one,read),n);
}
});
test("rehashing a corrupt field summary cannot stand in for the correct package, source, observation or author route",()=>{
	for(const [suite,mutate] of [
		["native-aliases",r=>{r.rows[0].member.member="rows";}]
		, ["native-lists",r=>{r.rows[0].caller=r.sources.cpp;}]
		, ["native-lists",r=>{r.rows[0].stdout="a".repeat(64);}]
		, ["php-aliases",r=>{r.rows[1]=r.rows[0];}]
		, ["php-variants",r=>{r.rows[1].facts.members[1].shape="array";}]
		, ["php-variants",r=>{r.rows[0].facts.sources.weak=r.rows[0].facts.sources.strict;}]
		, ["php-variants",r=>{delete r.originals.second;}]
	]){
		const key=suite+"-fields",r=JSON.parse(read(key)),m=new Map();mutate(r);
		const {candidate,rows,test,verifier}=r;r.comparison=hash({candidate,suite,test,verifier,rows});const raw=Buffer.from(canonicalJson(r)),p=ledger.containerFields[suite];
		const pins={...ledger.containerFields,[suite]: {...p,sha256: sha256(raw),comparison: r.comparison,originals: hash(r.originals)}};
		assert.throws(()=>addContainerFieldCells(m,{...ledger,containerFields: pins},n=>n===key?raw:read(n)));assert.equal(m.size,0);
	}
});
