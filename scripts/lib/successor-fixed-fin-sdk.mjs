/** @file Stock C and C++ deployments of direct, fixed Fin input and result bounds. */
import assert from "node:assert/strict";
import {sha256,canonicalJson} from "../../src/capsule/node.mjs";
import {nativeFinConsumer} from "../../tests/helpers/native-fin-consumers.mjs";
import {nativeFinReviewedIr} from "../../tests/helpers/reviewed-fin-fixture.mjs";
import {checkDirectFinDeclarations,directFinCallers,directFinChecks,directFinReview,directFinTrees} from "./candidate-direct-fin.mjs";
import {inspectStockValueSdk,nestedHosts,nestedRoutes} from "./successor-native-nested.mjs";

const name="native-fin",abi="native_fin",fixture="tests/fixtures/onboarding/native-fin",moduleName="NativeFin";
const sites=["fin/parameter","fin/result"],source="7399d8119ceced0dca35994130e85636025cb2340d7265dff9dd9062e4e17c3b";
const path=r=>r==="ordinary"?"ordinary-source":"reviewed-ir",pins=Object.fromEntries(nestedRoutes.map(r=>[r,directFinTrees[path(r)]]));
const config=()=>({schemaVersion: 1,modules: [moduleName],targets: Object.fromEntries(nestedHosts.map(h=>[h,{name,version: "1.0.0"}]))});
const caller=(route,h)=>{assert.ok(nestedRoutes.includes(route)&&nestedHosts.includes(h));const b=Buffer.from(nativeFinConsumer(h));assert.equal(sha256(b),directFinCallers[h]);return b;};
const review=()=>{const ir=nativeFinReviewedIr();assert.equal(sha256(canonicalJson(ir)),directFinReview);checkDirectFinDeclarations(ir);return ir;};
/**
 * Credit only a checked direct parameter and checked result per host and author (not live bounds or callback slots).
 *
 * @param rows - Four separate stock SDK deployments.
 */
export function fixedFinPositions(rows)
{
	assert.equal(rows.length,4);assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,4);const ids=[];
	for(const route of nestedRoutes)
	{
		const rr=rows.filter(r=>r.path===path(route));assert.deepEqual(rr.map(r=>r.profile).sort(),nestedHosts);
		for(const k of ["tree","model","binding","receipt"])assert.equal(new Set(rr.map(r=>r[k])).size,1,k);
		for(const r of rr)
		{
			const h=r.profile,checks=directFinChecks[h];assert.deepEqual([r.tree,r.caller,r.sites,r.checks,r.stdout],[pins[route],directFinCallers[h],sites,checks,sha256("fin-ok:"+checks+"\n")]);
			const components=r.libraries.filter(n=>/^libcomponent_[0-9a-f]{20}\.so$/u.test(n));assert.equal(components.length,1);
			assert.deepEqual(r.libraries,[...components,"libnative_fin.so","liblean_bridge_native.so","libleanshared.so",...h==="c"?["libgmp.so.10","libnative_fin_gmp.so"]:[]].sort());
			assert.equal(r.archive.path,"archives/"+name+"-1.0.0-"+h+".tar.gz");assert.ok(Number.isSafeInteger(r.archive.bytes)&&r.archive.bytes>0);
			for(const v of [r.archive.sha256,r.header,r.manifest,r.model,r.binding,r.receipt,r.runtime])assert.match(v,/^[0-9a-f]{64}$/u);
			for(const pos of ["parameter","result"])ids.push([h,"fin",r.path,pos].join("/"));
		}
	}
	assert.equal(new Set(rows.map(r=>r.receipt)).size,2);return ids.sort();
}
/**
 * Reconcile all seven compiled refinement contracts with their independently authored specification and original clients.
 *
 * @param dir - One cold release and compiler record.
 * @param route - Ordinary or reviewed author.
 * @param read - Candidate Git blob reader.
 * @param visit - Execute or replay a default SDK deployment.
 * @param blobs - First-build archive folder when replaying a byte-identical second receipt.
 */
async function inspect(dir,route,read,visit,blobs=dir)
{
	assert.equal(sha256(read("tests/helpers/native-fin-consumers.mjs")),"a0437bc542bfed6a765692cceff76f68b39d5f7e537263d1d1ab8a0d2de556fd");
	return inspectStockValueSdk(dir,route,visit,blobs,{
		name
		, abi
		, source
		, expected: review()
		, module: moduleName
		, tree: pins[route]
		, configuration: config()
		, lean: read(fixture+"/NativeFin.lean")
		, header: h=>"include/"+abi+(h==="cpp"?".hpp":".h")
		, witness: (ir,h,header)=>{
			checkDirectFinDeclarations(ir);
			for(const symbol of ["impossible","mirror","only","succ_huge","wrap","label","twice"])assert.match(header.toString(),new RegExp("\\b"+(h==="cpp"?"":abi+"_")+symbol+"\\s*\\(","u"));
			const checks=directFinChecks[h];return {caller: caller(route,h),sites,checks,values: {checks},stdout: "fin-ok:"+checks+"\n"};
		}
	});
}
export const fixedFinSpec={fixture,pins,review,config,caller,positions: fixedFinPositions,inspect};
