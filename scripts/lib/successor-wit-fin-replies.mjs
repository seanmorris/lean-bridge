/** @file Qualify actual Wasmtime host replies of Option (Fin n), including a bound wider than 64 bits. */
import assert from "node:assert/strict";
import {cp,readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {optionRepliesFixture,optionRepliesReview,optionRepliesConfig,optionReplyContract} from "./candidate-fin-option-replies.mjs";
import {singleWitCallerEvidence} from "./successor-wit-container-fields.mjs";
import {inspectWitValuePackage} from "./successor-wit-specializations.mjs";
import {witTypeDefinition as type} from "./successor-wit-type.mjs";

const trees={"ordinary-source": "bf10f9342bfcd6c692a8f5fe1083904880ece830ff3391e177ff7e0cf2e4618a","reviewed-ir": "6da787d2c9046dfe9b9829975d3d1f4770fcbbb3be80c5282127cf2c7dc85946"};
const name="finreplies",stem=name+"-1.0.0-wit-wasi",caller="10422f9cd079e2d025dc280490967011bd2ace02d054e8de112bdd5064565e14";
const review=()=>{const ir=optionRepliesReview();assert.equal(sha256(canonicalJson(ir)),"db5e9da23772219de1d4a5145baeed1dfd1a589a998452bcbdb9074637532be9");return ir;};
const config=route=>{assert.ok(Object.hasOwn(trees,route));return {...optionRepliesConfig(route==="ordinary-source"?"ordinary":"reviewed"),targets: {"wit-wasi": {name,version: "1.0.0"}}};};
const prepare=async(root,project,route,save)=>{
	await cp(join(root,optionRepliesFixture),project,{recursive: true});await save(join(project,"lean-bridge.exports.json"),config(route));
	if(route==="reviewed-ir")await save(join(project,"api.binding-ir.json"),review());
};
const programs=async()=>{
	const original=await readFile(new URL("../../tests/fixtures/successor-fin-replies/wasmtime.c",import.meta.url));assert.equal(sha256(original),caller);return {original};
};
const contract=ir=>optionReplyContract(ir);
const inspect=(dir,route,blobs=join(dir,"handoff"))=>inspectWitValuePackage(dir,route,blobs,{
	name
	, module: "FinReplies"
	, expected: review()
	, tree: trees[route]
	, config: config(route)
	, contract
	, lean: "25b147e9634f9353ca95ec8b83596f387718fb736db7721630776ceb8f9bb2bc"
});
const signatures=doc=>{
	const {calls}=contract(review()),nat=ref=>assert.deepEqual(type(doc,ref).kind,{list: "u32"});
	for(const iface of ["native","api"])
	{
		const hits=doc.interfaces.filter(i=>i.name===iface);assert.equal(hits.length,1);const fs=hits[0].functions;
		for(const key of ["maybe","none0","wide"])
		{
			const signature="function-"+sha256(calls[key].callback).slice(0,24),entry=fs[key],invoke=fs["invoke-"+signature];
			assert.equal(entry.kind,"freestanding");assert.equal(entry.params.length,1);nat(entry.result);
			assert.equal(invoke.kind,"freestanding");assert.equal(invoke.params.length,2);nat(invoke.params[1].type);
			for(const ref of [entry.params[0].type,invoke.params[0].type])
			{
				const handle=type(doc,ref).kind.handle,resource=type(doc,handle.borrow);
				assert.deepEqual([resource.name,resource.kind],[signature,"resource"]);
			}
			const option=type(doc,invoke.result).kind;assert.deepEqual(Object.keys(option),["option"]);nat(option.option);
		}
	}
};
const value={initial: 100,recovered: 200,wide: [10,0,10]};
const parseOutput=s=>{assert.equal(s,"replies:100,200,10,0,10\n");return value;};
const checked=singleWitCallerEvidence({name,stem,trees,caller: ()=>caller,contract: ()=>contract(review()),value,sites: route=>["wit-wasi/fin/"+route+"/callback-result"]});
export const witFinRepliesSuite={name,stem,trees,label: "Fin replies WIT",scope: "successor-wit-fin-replies",review,prepare,programs,inspect,signatures,parseOutput,...checked};
