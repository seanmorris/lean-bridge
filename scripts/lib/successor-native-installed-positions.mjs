/** @file Credit only the installed positions exercised by a particular public C/C++ application. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {nestedHosts,nestedRoutes} from "./successor-native-nested.mjs";

/**
 * Bind each published archive to its compiler records, public application and expected observations.
 *
 * @param rows - Replayed archive rows for both builds' matching products.
 * @param spec - Independent application pins and exercised API position.
 */
export function nativeInstalledPositions(rows,spec)
{
	const {name,pins,callerIds,shape,position,checks,output}=spec;
	assert.equal(rows.length,4);assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,4);const ids=[];
	for(const route of nestedRoutes)
	{
		const path=route==="ordinary"?"ordinary-source":"reviewed-ir",rr=rows.filter(r=>r.path===path);assert.deepEqual(rr.map(r=>r.profile).sort(),nestedHosts);
		for(const k of ["binding","model","receipt","tree"])assert.equal(new Set(rr.map(r=>r[k])).size,1);
		for(const r of rr)
		{
			const h=r.profile;assert.deepEqual([r.tree,r.sites,r.caller,r.checks,r.stdout],[pins[route],[shape+"/"+position],callerIds[h],checks(h),sha256(output(h))]);
			assert.equal(r.archive.path,"archives/"+name+"-1.0.0-"+h+".tar.gz");assert.ok(Number.isSafeInteger(r.archive.bytes)&&r.archive.bytes>0);
			for(const id of [r.archive.sha256,r.manifest,r.binding,r.runtime,r.model,r.header,r.receipt])assert.match(id,/^[0-9a-f]{64}$/u);
			const components=r.libraries.filter(n=>/^libcomponent_[a-f0-9]{20}\.so$/u.test(n));assert.equal(components.length,1);
			assert.deepEqual(r.libraries,[...components,"lib"+name+".so","liblean_bridge_native.so","libleanshared.so",...h==="c"?["lib"+name+"_gmp.so","libgmp.so.10"]:[]].sort());
			ids.push([h,shape,path,position].join("/"));
		}
	}
	assert.equal(new Set(rows.map(r=>r.receipt)).size,2);return ids.sort();
}
