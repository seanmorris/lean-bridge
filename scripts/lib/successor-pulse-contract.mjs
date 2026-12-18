/** @file Independently specify the Pulse contract used as input to reviewed C and C++ SDK builds. */
import assert from "node:assert/strict";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

export const pulseBinding="c3d949a9273dedc5f38155a919b55371792f4af784419876906e00be16d5a56d",pulseDocument="5c0415471af3086eb1776b3a33d14b6daccafc37f6f3b8ddfa4abe46e083f54d";
const pr=name=>({kind: "primitive",name}),docs=summary=>({summary,details: ""});
const result={kind: "apply",constructor: "result",arguments: [pr("uint32"),pr("string")]};
const io="error:IO.Error",start="error:EIO.Pulse.checked",step="error:AsyncStep.Pulse.series";
/**
 * Construct both authors' expected interface from Pulse.lean's declared effects, task results and pull protocol.
 * This is an input to the reviewed build; it never reads a build output. Compare against the independently
 * pinned original document so an accidental edit cannot silently move the baseline.
 */
export function pulseReview()
{
	const inputs=[
		["bytes","bytes","pure","promise",["v:bytes"],"bytes",[]]
		, ["checked","checked","EIO","promise",["reject_start:bool","reject_value:bool","text:string"],result,[start]]
		, ["closes","closes","IO","value",[],"uint32",[io]]
		, ["ioTask","io_task","IO","promise",["reject:bool"],"unit",[io]]
		, ["late","late","BaseIO","promise",["cooperate:bool","v:int64"],"int64",[]]
		, ["pulls","pulls","IO","value",[],"uint32",[io]]
		, ["release","release","IO","value",[],"unit",[io]]
		, ["reset","reset","IO","value",[],"unit",[io]]
		, ["series","series","IO","async-iterator",["fail:bool","paused:bool","label:string"],result,[io,step]]
		, ["state","state","IO","value",[],"uint32",[io]]
	];
	const declarations=inputs.map(([lean,name,effect,resultMode,args,ret,errors])=>{
		const declaration="Pulse."+lean,task=resultMode==="promise",pull=resultMode==="async-iterator";
		const extensions={"lean-bridge.dev/host-members": [],"lean-lang.org/effect": effect};
		if(task)extensions["lean-lang.org/delivery"]="Task";
		if(pull)extensions["lean-bridge.dev/pull-protocol"]={open: declaration,next: "Pulse.next",close: "Pulse.close"};
		const parameters=args.map(a=>{
			const [id,t]=a.split(":");return {name: id,type: pr(t),mutability: "immutable",ownership: "copy",lifetime: null,default: null,optional: false};
		});
		return {
			assurance: []
			, capabilities: []
			, documentation: docs(task?"Await the Lean task returned by "+declaration+".":pull?"Pull elements from Pulse.series; close on exhaustion or early exit.":"Synchronous IO entry "+declaration+".")
			, effects: [...task||pull?["async"]:[],...errors.length?["fails"]:[],...effect==="pure"?[]:["nondeterministic"]]
			, failure: {errors,mode: errors.length?"declared":"none",unexpected: "poison-runtime"}
			, id: "lean:"+declaration
			, kind: "function"
			, mutability: "immutable"
			, name
			, overloadKey: declaration
			, owner: null
			, parameters
			, receiver: null
			, result: {ownership: "copy",lifetime: null,type: typeof ret==="string"?pr(ret):ret}
			, resultMode
			, source: {producer: "lean",declaration,extensions}
			, typeParameters: []};
	});
	const errors=[[io,"IOError",null,"A synchronous Lean IO failure."],[start,"EIO_Pulse_checked",pr("string"),"Typed synchronous failure of Pulse.checked."],[step,"AsyncStep_Pulse_series",pr("uint16"),"Failure while pulling from Pulse.series."]].map(([id,name,payload,summary])=>({id,name,category: "domain",payload,documentation: docs(summary)}));
	const api={schemaVersion: 3,component: {name: "pulse",version: "1.0.0",id: "pulse@1.0.0"},producers: [{id: "lean",tool: "Lean",toolVersion: "4.32.2",adapter: "lean-bridge-host-exports",adapterVersion: 1,extensions: {}}],declarations,errors,types: [],documentation: docs("Compiled task API for pulse."),assurance: [],capabilities: []};
	assert.equal(hashBindingIr(api),pulseBinding);assert.equal(sha256(canonicalJson(api)),pulseDocument);return api;
}
