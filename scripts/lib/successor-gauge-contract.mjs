/** @file Reconstitute the independently pinned C/C++ Gauge APIs before building either author route. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlPairReview} from "./candidate-perl-pair-project.mjs";
import {workshopPins,workshopReview} from "./successor-workshop-contract.mjs";

// Source identities and installed programs from {c,cpp}-host-record-20261126.
// Historical run results are not credited on the successor.
export const gaugeNative={
	c: {
		caller: "03f659ca2e3c88a1efa6bc32e07376f42f3c352e6ef2779649bb0f083280c9a7"
		, ordinary: "7d231b834a0b95d337bff47d12ffbe81cc8273834abd01eda1275028e7f50f36"
		, reviewed: "13613122d968d0247e0195312e52aaec8f93b5b62a26724a1c07ab48dc767b49"
		, bindings: ["2c3eec4ff4b2442f5965e3095c918dbcf0ebb2924efb973459c933a97be2c237","38e4373b4d419ac761daf80fe357215004ebbcfe59ca9f629b9c6c7149f1eda4"]
		, review: "8c3dcde7aefdbb45e0c3d640b80688bfb36b217fdda98a116ef11f5556c3eedd"
		, output: "C11 records: original objects, copied bytes and Nat, validation, capture, failed partial output and independent final owners\n"
	}
	, cpp: {
		caller: "64df4dc0e87f88d5bdb287fed6909006c195fa7f685f58969476efcfeb6fcd72"
		, ordinary: "2ac73a829b76533bd692f340c45e54f729838041c3d67c4ba16ee415bc842d7e"
		, reviewed: "9411c3426acf1c7a89079e05d9f63c233f816b35e4608d1ef24d6c3bd402e62e"
		, bindings: ["8ce0b8a7a0ddd227b7ca6acbee17c80b696bcb8cdb6788d2557ac89a8ca83484","071c1fcccee3f49d6137980ac1138ba83a02a3ba039cc0d2e9a9e06aac33f7fe"]
		, review: "bbc67cf6226620eb2294dde0776b92d7b3031702c4129679c9c921c637e59cbd"
		, output: "C++ records: original shared owners, copied values, typed identity, rollback and independent RAII\n"
	}
};
/**
 * Reuse the published CMake usage; the release receipt pins the exact archive.
 *
 * @param h - Native host.
 */
export const gaugeCmake=h=>{
	assert.ok(Object.hasOwn(gaugeNative,h));
	return {target: "cmake-client",source: "cmake_minimum_required(VERSION 3.18)\nproject(record_client "+(h==="cpp"?"CXX":"C")+")\nfind_package(LeanBridgeWorkshop CONFIG REQUIRED)\nadd_executable(cmake-client consumer."+h+")\ntarget_link_libraries(cmake-client PRIVATE LeanBridge::workshop)\n"};
};
/**
 * Pair's record contract is shared with Perl, but its native Box, closure owner, member imports and host error are not.
 *
 * @param h - C or C++ owner.
 * @param imports - Author's native host declaration.
 * @param route - The reviewed route additionally documents its original meter.
 */
export function gaugePublicApi(h,imports,route)
{
	assert.ok(Object.hasOwn(gaugeNative,h)&&["ordinary","reviewed"].includes(route));
	const native=workshopReview(h,imports),p=gaugeNative[h],label=h==="cpp"?"C++":"C",owner=h+"-host-binding";
	const ir=perlPairReview(readFileSync(new URL("../../tests/fixtures/candidate-perl-pair/Gauge.binding-ir.json",import.meta.url)));
	ir.component=native.component;ir.documentation=native.documentation;ir.errors=native.errors.slice(0,2);
	const closure=ir.types[0],call=closure.callable,hash=workshopPins[h].imports;
	ir.types[1]={...native.types[0],aggregate: null};const box=ir.types[1];assert.deepEqual(box.host.targets,[h]);
	closure.name="LeanClosure"+sha256(canonicalJson({component: ir.component,declaration: "Gauge.choose",argument: call.parameters[0].type,reply: call.result.type,imports: hash,capabilities: [],errors: call.failure.errors,owner})).slice(0,20);
	closure.id="bridge:"+closure.name;closure.source.extensions["lean-bridge.dev/closure-owner"]=owner;
	const pair=ir.types.find(t=>t.id==="lean:Gauge.Pair");pair.fields[0].documentation.summary=route==="reviewed"?"Original meter retained by the "+label+" owner.":"Field Gauge.Pair.lead.";
	for(const d of ir.declarations)
	{
		const ex=d.source.extensions;ex["lean-bridge.dev/host-imports-sha256"]=hash;
		if(ex["lean-bridge.dev/host-members"].length)
		{ex["lean-bridge.dev/host-members"]=[box.source.declaration+".read"];d.failure.errors=[ir.errors[0].id,ir.errors[1].id];}
		if(d.name==="choose")d.result.type.id=closure.id;
	}
	assert.equal(hostPublicHash(ir),p.bindings[Number(route==="reviewed")]);
	if(route==="reviewed")assert.equal(sha256(canonicalJson(ir)),p.review);
	return ir;
}
