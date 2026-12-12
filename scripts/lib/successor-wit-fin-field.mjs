/** @file Bind the installed FinRecords.bump call to Tile.digit's actual Fin 5 bound. */
import assert from "node:assert/strict";
import {cp,readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {finRecordReviewedIr} from "../../tests/helpers/reviewed-fin-record-fixture.mjs";
import {finRecordRefinements,finRecordTargets} from "../../tests/helpers/fin-record-install.mjs";
import {singleWitCallerEvidence} from "./successor-wit-container-fields.mjs";
import {inspectWitValuePackage} from "./successor-wit-specializations.mjs";
import {witTypeDefinition} from "./successor-wit-type.mjs";

const trees={"ordinary-source": "34a10d9e1605235cbfa793719fe654159afcb667ffc6a422711419ce0a98c52f","reviewed-ir": "17838f9d76516916a7e8f5eea2d32005783ca844e236a7ccc1232508c8ca2425"};
const name="finrecords",stem=name+"-1.0.0-wit-wasi",caller="ecea2dacf74ced2f3f22f2b66181ca791d5f6dd0d2bdecf763ed14c26f2c212c";
const review=()=>{const ir=finRecordReviewedIr();assert.equal(sha256(canonicalJson(ir)),"8567eb3454fcc818645aa97c4b406c0c7b0e6be3f539592730ecff8a92a5b9f5");return ir;};
const config=route=>{
	assert.ok(Object.hasOwn(trees,route));return {schemaVersion: 1,modules: ["FinRecords"],...route==="ordinary-source"?{exports: Object.keys(finRecordRefinements)}:{},targets: Object.fromEntries([finRecordTargets["wit-wasi"]])};
};
const prepare=async(root,project,route,save)=>{
	await cp(join(root,"tests/fixtures/onboarding/native-fin-records"),project,{recursive: true});await save(join(project,"lean-bridge.exports.json"),config(route));
	if(route==="reviewed-ir")await save(join(project,"api.binding-ir.json"),review());
};
const programs=async()=>{const original=await readFile("tests/fixtures/fin-record-consumers/wit-wasi.c");assert.equal(sha256(original),caller);return {original};};
const value={checks: 2056};
const parseOutput=s=>{assert.equal(s,"fin-record-ok:2056\n");return value;};
/**
 * Locate the field used by the original bump client and verify which member has the bound.
 *
 * @param ir - Independent review or compiled Binding IR.
 */
export function finFieldContract(ir)
{
	const id="lean:FinRecords.Tile",type={kind: "named",id},tile=ir.types.find(t=>t.id===id),call=ir.declarations.find(d=>d.id==="lean:FinRecords.bump");
	assert.deepEqual([call.parameters.map(p=>p.type),call.result.type],[[type],type]);assert.equal(tile.kind,"record");
	assert.deepEqual(tile.fields.map(f=>[f.name,f.type]),["digit","count"].map(n=>[n,{kind: "primitive",name: "nat"}]));
	const refinements=tile.source.extensions["lean-lang.org/nominal-refinements"];assert.deepEqual(refinements,{kind: "record",fields: [{kind: "fin",bound: "5"},null]});
	return {declaration: call.id,record: id,member: tile.fields[0].name,refinement: refinements.fields[0]};
}
const inspect=(dir,route,blobs=join(dir,"handoff"))=>inspectWitValuePackage(dir,route,blobs,{
	name,module: "FinRecords",expected: review(),tree: trees[route]
	, config: config(route),contract: finFieldContract
	, lean: "419dcccad2f2a6cafb828315e0e51ee3747ad15a3fe3c7a5e74deb7a532dd299"
	, checkModel: m=>assert.deepEqual(Object.fromEntries(m.exports.map(e=>[e.name,e.refinements])),finRecordRefinements)
});
const signatures=doc=>{
	for(const name of ["native","api"])
	{
		const matches=doc.interfaces.filter(i=>i.name===name);assert.equal(matches.length,1);const fn=matches[0].functions.bump;
		assert.deepEqual([fn.kind,fn.params.length],["freestanding",1]);
		for(const ref of [fn.params[0].type,fn.result])
		{
			const tile=witTypeDefinition(doc,ref);assert.ok([doc.types[ref].name,tile.name].includes("tile"));assert.deepEqual(tile.kind.record.fields.map(f=>[f.name,witTypeDefinition(doc,f.type).kind]),["digit","count"].map(n=>[n,{list: "u32"}]));
		}
	}
};
const checked=singleWitCallerEvidence({name,stem,trees,caller: ()=>caller,contract: ()=>finFieldContract(review()),value,sites: route=>["wit-wasi/fin/"+route+"/field"]});
export const finFieldWitSuite={name,stem,trees,label: "Fin field WIT",scope: "successor-wit-fin-field",review,prepare,programs,inspect,signatures,parseOutput,...checked};
