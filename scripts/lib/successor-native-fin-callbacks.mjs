/** @file Require a real borrowed host parameter or a host-produced optional reply, not a Lean-created closure result. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {compilePrimitiveCSurface} from "../../src/backends/c/primitive-surface.mjs";
import {callbackFinConfiguration,callbackFinFixture,callbackFinReviewedIr} from "../../tests/helpers/callback-fin-fixture.mjs";
import {optionRepliesConfig,optionRepliesFixture,optionRepliesReview,optionReplyContract} from "./candidate-fin-option-replies.mjs";
import {managedCallbackFinContract} from "./candidate-managed-callback-fin.mjs";
import {inspectStockValueSdk,nestedHosts,nestedRoutes} from "./successor-native-nested.mjs";

const kinds={
	"fin-callback-input": {
		name: "reviewedcallbacks"
		, module: "ReviewedCallbacks"
		, fixture: callbackFinFixture
		, pins: {ordinary: "974cf5d8d7aa96590a2e0f76bc11da561ab9b93b1462faf940b3a49a2e39bb3e",reviewed: "02aa5f5ba2559b98dbe58c046d022045264ef8ee105a2d1e2b304a10217b8e7e"}
		, lean: "86bf340d6072fc538e1c020b24194cea0a668f8839c58fe141c4fd722c07a1cd"
		, review: callbackFinReviewedIr
		, base: callbackFinConfiguration
		, reviewHash: "4dba9813f6b740b40b95f1c7bfb2dd2ed46d8db64eba4d200011424dd70c4c67"
		, contract: managedCallbackFinContract
		, site: "callback-parameter",checks: {c: 266,cpp: 260}
		, callerIds: {c: "a9ef1bd6032fe0d861aa6c18cb68d0cf57fbdffb0be61923e29f5b6f5aefbc42",cpp: "672b205b828fcd41fc46854fb4b2d22235fb408f24103bcf0ce75e44a9c5a9c8"}
	}
	, "fin-callback-reply": {
		name: "finreplies",module: "FinReplies",fixture: optionRepliesFixture
		, pins: {ordinary: "feb20c8b887c7ca0c28d7b632a364c5f8ee09614a591610541687a7408d89cc2",reviewed: "c66a5e9fecdffa9f9b9dedd0a0a15a770f1b4ba32896e5deba08dbc8f5d46649"}
		, lean: "25b147e9634f9353ca95ec8b83596f387718fb736db7721630776ceb8f9bb2bc"
		, review: optionRepliesReview
		, base: optionRepliesConfig
		, reviewHash: "db5e9da23772219de1d4a5145baeed1dfd1a589a998452bcbdb9074637532be9"
		, contract: optionReplyContract
		, site: "callback-result"
		, checks: ["valid","absent","empty-bound","limit","limit+1","continuation-suppressed","recovered","wide-limit"]
		, callerIds: {c: "6be6eb9575e2c9caee85b0a7917d9e2ad877664906a8a78805660cd6c98e3331",cpp: "48c50621db96bf2d1f647b959161bda370f7c9bb07f18b886ab03f8332070843"}
	}
};
/**
 * Describe one self-contained paired build. Share validation across the two public directions, never coverage credit.
 *
 * @param kind - Input or reply fixture.
 */
export function nativeFinCallbackSpec(kind)
{
	assert.ok(Object.hasOwn(kinds,kind));const s=kinds[kind],{name,pins,fixture}=s,input=kind==="fin-callback-input";
	const review=()=>{const ir=s.review();assert.equal(sha256(canonicalJson(ir)),s.reviewHash);s.contract(ir);return ir;};
	const config=route=>({...s.base(route),targets: Object.fromEntries(nestedHosts.map(h=>[h,{name,version: "1.0.0"}]))});
	const output=h=>input?"reviewed-callback-fin-ok:"+s.checks[h]+"\n":"replies:100,150,2,184467440737095516170\n";
	const sites=["fin/"+s.site],checks=h=>input?s.checks[h]:s.checks;
	const caller=(route,h,read)=>{
		assert.ok(nestedRoutes.includes(route)&&nestedHosts.includes(h));
		let bytes=input?read("tests/fixtures/reviewed-callback-fin-consumers/"+h+"."+h):readFileSync(new URL("../../tests/fixtures/successor-fin-replies/consumer."+h,import.meta.url));
		if(h==="c")
		{
			const ir=review(),abi=compilePrimitiveCSurface(ir,{callables: true,structuredCallables: true,compounds: true,lists: true,variants: true}),names={};
			const entries=input?ir.declarations.toSorted((a,b)=>a.id<b.id?-1:a.id>b.id?1:0):ir.declarations;
			for(const d of entries)
			{
				const key=d.name.toUpperCase(),result=abi.callbacks.get(d.result.type.id);
				if(result)names["CLOSURE_"+key]=abi.prefix+"_owned_"+result.field;
				for(const [i,p] of d.parameters.entries())
				{
					const cb=abi.callbacks.get(p.type.id);if(cb)names["HOST_"+key+(i?"_SECOND":"")]=abi.prefix+"_"+cb.field;
				}
			}
			bytes=Buffer.from(Object.entries(names).map(([k,v])=>"#define "+k+" "+v).join("\n")+"\n"+bytes);
		}
		assert.equal(sha256(bytes),s.callerIds[h]);return bytes;
	};
	const inspect=(dir,route,read,visit,blobs=dir)=>inspectStockValueSdk(dir,route,visit,blobs,{
		name
		, module: s.module
		, configuration: config(route)
		, expected: review()
		, source: s.lean
		, tree: pins[route]
		, lean: read(fixture+"/"+s.module+".lean")
		, witness: (ir,h,header)=>{
			assert.deepEqual(s.contract(ir),s.contract(review()));
			for(const symbol of input?["visit","scaler","counter"]:["maybe","none0","wide","twice"])assert.ok(header.includes(symbol+"("),symbol);
			return {caller: caller(route,h,read),sites,checks: checks(h),stdout: output(h)};
		}
	});
	const positions=rows=>{
		assert.equal(rows.length,4);assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,4);const ids=[];
		for(const route of nestedRoutes)
		{
			const path=route==="ordinary"?"ordinary-source":"reviewed-ir",rr=rows.filter(r=>r.path===path);assert.deepEqual(rr.map(r=>r.profile).sort(),nestedHosts);
			for(const k of ["binding","model","receipt","tree"])assert.equal(new Set(rr.map(r=>r[k])).size,1);
			for(const r of rr)
			{
				const h=r.profile;assert.deepEqual([r.tree,r.sites,r.caller,r.checks,r.stdout],[pins[route],sites,s.callerIds[h],checks(h),sha256(output(h))]);
				assert.equal(r.archive.path,"archives/"+name+"-1.0.0-"+h+".tar.gz");assert.ok(Number.isSafeInteger(r.archive.bytes)&&r.archive.bytes>0);
				for(const id of [r.archive.sha256,r.manifest,r.binding,r.runtime,r.model,r.header,r.receipt])assert.match(id,/^[0-9a-f]{64}$/u);
				const components=r.libraries.filter(n=>/^libcomponent_[a-f0-9]{20}\.so$/u.test(n));assert.equal(components.length,1);
				assert.deepEqual(r.libraries,[...components,"lib"+name+".so","liblean_bridge_native.so","libleanshared.so",...h==="c"?["lib"+name+"_gmp.so","libgmp.so.10"]:[]].sort());
				ids.push([h,"fin",path,s.site].join("/"));
			}
		}
		assert.equal(new Set(rows.map(r=>r.receipt)).size,2);return ids.sort();
	};
	return {fixture,pins,config,review,caller,inspect,positions};
}
