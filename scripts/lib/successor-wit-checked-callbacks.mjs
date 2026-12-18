/** @file Use the original checked Wasmtime callback clients, crediting only the directions the host actually exercises. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,readFile} from "node:fs/promises";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {callbackFinConfiguration,callbackFinReviewedIr} from "../../tests/helpers/callback-fin-fixture.mjs";
import {callbackSubtypeConfiguration} from "../../tests/helpers/callback-subtype-fixture.mjs";
import {independentSubtypeReview,reviewPath} from "./candidate-independent-subtype.mjs";
import {portableCheckedContract} from "./candidate-portable-checked.mjs";
import {managedCallbackFinContract,managedRefinements} from "./candidate-managed-callback-fin.mjs";
import {witCheckedSpecs} from "./candidate-wit-checked-callbacks.mjs";
import {singleWitCallerEvidence} from "./successor-wit-container-fields.mjs";
import {inspectWitValuePackage} from "./successor-wit-specializations.mjs";

const repo=fileURLToPath(new URL("../..",import.meta.url));
const pins={
	subtype: {trees: {"ordinary-source": "16d3854978a1406d9b40b51228b42e2f35198fbda6531d461508d50841426a0f","reviewed-ir": "6db24c1e97ef896e84681889a93c47d88708e75aacec2451437b382ed3d71f6e"},lean: "4eef12901f9b50dbecd449a8f03c112a5e9977618093637cb9e2a22fee7359f6",caller: "037f809675c379a9f80b786188283282d6cd010d2f5cba72742664c9fc3b0af0"}
	, fin: {trees: {"ordinary-source": "c4df6d1e71210787581e45140b617505e4563c7fb0e0ed309024ae75c05285af","reviewed-ir": "229f7baacd3ad5417fab6a6545c59a66474005f46c8ae68fa7208081701525df"},lean: "86bf340d6072fc538e1c020b24194cea0a668f8839c58fe141c4fd722c07a1cd",caller: "33a0bb036c28d88d2ff24a4f24837c7368f76ded20a453250abc9f0c9459a3a9"}
};
/**
 * Build from the original ordinary selection or from a frozen independent review, never from the first build's output.
 *
 * @param kind - Subtype or fixed Fin.
 */
export function witCheckedCallbackSuite(kind)
{
	assert.ok(Object.hasOwn(pins,kind));const {trees,lean,caller}=pins[kind],sub=kind==="subtype";
	const {name,checks,exports}=witCheckedSpecs[kind],spec=managedRefinements[kind],stem=name+"-1.0.0-wit-wasi";
	const review=()=>{
		if(sub)return independentSubtypeReview(execFileSync("git",["-C",repo,"show","HEAD:"+reviewPath]));
		const ir=callbackFinReviewedIr();assert.equal(sha256(canonicalJson(ir)),"4dba9813f6b740b40b95f1c7bfb2dd2ed46d8db64eba4d200011424dd70c4c67");return ir;
	};
	const contract=ir=>sub?portableCheckedContract("callback-subtype",ir):managedCallbackFinContract(ir);
	const config=route=>{
		assert.ok(Object.hasOwn(trees,route));return {...(sub?callbackSubtypeConfiguration:callbackFinConfiguration)(route==="ordinary-source"?"ordinary":"reviewed"),targets: {"wit-wasi": {name,version: "1.0.0"}}};
	};
	const prepare=async(root,project,route,save)=>{
		await cp(join(root,"tests/fixtures/onboarding",spec.fixture),project,{recursive: true});await save(join(project,"lean-bridge.exports.json"),config(route));
		if(route==="reviewed-ir")await save(join(project,"api.binding-ir.json"),review());
	};
	const programs=async()=>{const original=await readFile("tests/fixtures/callback-"+kind+"-consumers/wit-wasi.c");assert.equal(sha256(original),caller);return {original};};
	const inspect=(dir,route,blobs=join(dir,"handoff"))=>inspectWitValuePackage(dir,route,blobs,{name,module: spec.module,lean,expected: review(),tree: trees[route],config: config(route),contract});
	const signatures=doc=>{
		for(const name of ["api","native"])
		{
			const matches=doc.interfaces.filter(i=>i.name===name);assert.equal(matches.length,1);const {functions}=matches[0];
			for(const key of exports)
			{const fn=functions[key];assert.equal(fn?.kind,"freestanding",key);assert.equal(fn.params.length,key==="apply"?2:1,key);}
			assert.ok(Object.keys(functions).some(k=>k.startsWith("invoke-function-")));assert.ok(doc.types.some(t=>t.kind==="resource"&&t.name?.startsWith("function-")));
		}
	};
	// counter returns a Lean-created function yielding Fin. It does not test an application returning Fin to Lean.
	const sites=route=>(sub?["callback-parameter","callback-result"]:["callback-parameter"]).map(s=>["wit-wasi",kind,route,s].join("/"));
	const checked=singleWitCallerEvidence({name: spec.artifact,stem,trees,caller: ()=>caller,contract: ()=>contract(review()),value: {checks},sites});
	return {name,stem,trees,scope: "successor-wit-checked-callback-"+kind,label: spec.label+" callback WIT",sites,review,prepare,programs,inspect,signatures,...checked};
}
