/** @file Independently described sync Journal contract: returned Except, thrown EIO and filesystem IO are separate channels. */
import assert from "node:assert/strict";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

export const journalBinding="a1184ea68d030deb3e6d9adc8293c6551cabbb557724ddf22684345f92a1cb5a",journalDocument="4be8cfea5c76a24aa09bd15a13ff3ae0477729ae6d009c46ab12ec90926503f5";
const docs=summary=>({summary,details: ""}),primitive=name=>({kind: "primitive",name});
const cap="capability:native.filesystem",io="error:IO.Error",eio="error:EIO.Journal.choose";
/** State the reviewed input from Journal.lean; never take the ordinary compiler output as the reviewed build input. */
export function journalReview()
{
	const u=primitive("uint32"),s=primitive("string"),b=primitive("bool"),payload={kind: "apply",constructor: "result",arguments: [s,u]};
	const declarations=[
		["bump","BaseIO",{amount: u},u]
		, ["choose","EIO",{reject: b,tag: b,text: s},payload]
		, ["count","BaseIO",{},u]
		, ["echo","pure",{value: u},u]
		, ["read","IO",{path: s},s]
		, ["store","IO",{path: s,text: s},primitive("unit")]
	].map(([name,effect,args,type])=>{
		const declaration="Journal."+name,fs=effect==="IO",errors=fs?[io]:effect==="EIO"?[eio]:[];
		const parameters=Object.entries(args).map(([n,t])=>({name: n,type: t,ownership: "copy",lifetime: null,mutability: "immutable",optional: false,default: null}));
		return {
			id: "lean:"+declaration
			, name
			, kind: "function"
			, owner: null
			, overloadKey: declaration
			, typeParameters: []
			, receiver: null
			, parameters
			, result: {type,ownership: "copy",lifetime: null}
			, mutability: "immutable"
			, effects: [...errors.length?["fails"]:[],...effect==="pure"?[]:["nondeterministic"]]
			, failure: {mode: errors.length?"declared":"none",errors,unexpected: "poison-runtime"}
			, resultMode: "value"
			, capabilities: fs?[cap]:[]
			, assurance: []
			, documentation: docs((effect==="pure"?"Pure":"Synchronous "+effect)+" entry "+declaration+".")
			, source: {producer: "lean",declaration,extensions: {"lean-lang.org/effect": effect,"lean-bridge.dev/host-members": [],...fs?{"lean-bridge.dev/native-effects-v1": {call: [cap]}}:{}}}
		};
	});
	const api={
		schemaVersion: 3
		, component: {id: "journal@1.0.0",name: "journal",version: "1.0.0"}
		, producers: [{id: "lean",adapter: "lean-bridge-host-exports",adapterVersion: 1,tool: "Lean",toolVersion: "4.32.2",extensions: {}}]
		, types: []
		, declarations
		, errors: [
			{id: io,name: "IOError",category: "domain",payload: null,documentation: docs("A synchronous Lean IO failure.")}
			, {id: eio,name: "EIO_Journal_choose",category: "domain",payload,documentation: docs("Typed synchronous failure of Journal.choose.")}
		]
		, capabilities: [{id: cap,category: "runtime",requirement: "required",documentation: docs("Read or change files, directories, or their metadata.")}]
		, assurance: []
		, documentation: docs("Compiled synchronous IO API for journal.")
	};
	assert.equal(hashBindingIr(api),journalBinding);assert.equal(sha256(canonicalJson(api)),journalDocument);return api;
}
