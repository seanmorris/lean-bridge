/** @file Qualify StructuralSubtypes.scalar through the unmodified route-specific Wasmtime clients. */
import assert from "node:assert/strict";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {structuralSubtypeReview} from "../../tests/helpers/structural-subtype-installed-fixture.mjs";
import {structuralSubtypeWitConfiguration,structuralSubtypeWitCaller,structuralSubtypeWitCounts,parseStructuralSubtypeWitResult} from "../../tests/helpers/structural-subtype-wit-fixture.mjs";
import {checkSubtypeDeclaration,configureSubtype,directSite,subtypePins} from "./candidate-direct-subtype.mjs";
import {singleWitCallerEvidence} from "./successor-wit-container-fields.mjs";
import {inspectWitValuePackage} from "./successor-wit-specializations.mjs";
import {witTypeDefinition} from "./successor-wit-type.mjs";

const routes={"ordinary-source": "ordinary","reviewed-ir": "reviewed"};
const trees={"ordinary-source": "1329bbeea0acd704319141c1091e5a7b7f1ec9e2ee8a57d863c15adb988aa3b1","reviewed-ir": "cb661ecc90decb5297e209d270e8869f0ddfb6c6c53e66fb79ee6654b2f59775"};
const callers={"ordinary-source": "2c244dc43256f9c4e582bd0b86e01b104ba2aef7235d8454f4baa9b937a1114f","reviewed-ir": "c46dfabb94807e1e36608dc450c668ee7ed98b18b3e7718ed67a5ddc4f30dfc9"};
const name="structuralsubtypes",stem=name+"-1.0.0-wit-wasi",lean="a5c559c1122a1bdc2a2264b2d1a0f5987b71fcbb1fddd400948f34a0cb211a5f";
const review=()=>{const ir=structuralSubtypeReview();assert.equal(sha256(canonicalJson(ir)),subtypePins.review);checkSubtypeDeclaration(ir);return ir;};
const config=route=>structuralSubtypeWitConfiguration(routes[route]);
const contract=ir=>{checkSubtypeDeclaration(ir);return ir.declarations.find(d=>d.id==="lean:StructuralSubtypes.scalar").source.extensions["lean-lang.org/refinements"];};
const prepare=(root,project,route)=>configureSubtype(root,project,route,review(),config(route).targets);
const programs=async route=>{const original=Buffer.from(await structuralSubtypeWitCaller(routes[route]));assert.equal(sha256(original),callers[route]);return {original};};
const inspect=(dir,route,blobs=join(dir,"handoff"))=>inspectWitValuePackage(dir,route,blobs,{
	name,module: "StructuralSubtypes",lean,expected: review()
	, tree: trees[route],config: config(route),contract
	, checkModel: m=>assert.deepEqual(m.exports.filter(e=>e.name==="StructuralSubtypes.scalar").map(e=>e.refinements),[directSite])
});
const signatures=document=>{
	for(const iface of ["api","native"])
	{
		const matches=document.interfaces.filter(i=>i.name===iface);assert.equal(matches.length,1);const fn=matches[0].functions.scalar;
		assert.equal(Object.keys(matches[0].functions).length,12);assert.deepEqual([fn.name,fn.kind,fn.params.length],["scalar","freestanding",1]);
		for(const ref of [fn.params[0].type,fn.result])assert.deepEqual(witTypeDefinition(document,ref).kind,{list: "u32"});
	}
};
const checked=singleWitCallerEvidence({name,stem,trees,contract: ()=>contract(review()),caller: route=>callers[route],value: structuralSubtypeWitCounts,sites: route=>["parameter","result"].map(site=>["wit-wasi","subtype",route,site].join("/"))});
export const directSubtypeWitSuite={name,stem,trees,scope: "successor-wit-direct-subtype",label: "Structural Subtype WIT",review,config,prepare,programs,inspect,signatures,parseOutput: parseStructuralSubtypeWitResult,...checked};
