/** @file Distinguish installed cursor behavior from the loader failing before main. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {portableSearch} from "./candidate-systems-install-handoff.mjs";

export const nativeDialsCallers={
	c: "133b5d9d8925012fb8e65bf1f706088f1635d33cb37e12c71fd9acef46c3de18"
	, cpp: "2c4ceec0cdf6c5035c7ea7c3edd739c9af54fe6d97ba91dbaa0c4f9810aa788a"
};
const hash=x=>assert.match(x,/^[a-f0-9]{64}$/u);
const keys=(v,expected)=>assert.deepEqual(Object.keys(v).sort(),expected);
const successful=x=>{
	keys(x,["exit","finalizer","search","selected"]);assert.equal(x.exit,0);assert.equal(x.finalizer,"closed");
	for(const f of ["liblbc_dials.so","libleanshared.so","liblean_bridge_native.so"])hash(x.selected["lib/"+f]);
	for(const v of Object.values(x.selected))hash(v);
};
/**
 * Qualify the control only when both package interfaces work without a path to the old SDK.
 *
 * @param builds - Producer identities from both independent compilations.
 * @param runs - Real observations for C and C++ and both author routes.
 * @param occupied - Require the original location to have been repopulated with the package.
 */
export function nativeDialsVerdict(builds,runs,occupied=false)
{
	const failures=[];keys(builds,["c","cpp"]);keys(runs,["c","cpp"]);
	for(const target of ["c","cpp"])
	{
		const author=builds[target];assert.match(author.candidate,/^[a-f0-9]{40}$/u);assert.equal(author.candidate,builds.c.candidate);
		hash(author.review);hash(author.reviewSource);assert.equal(author.review,builds.c.review);
		for(const v of [author.rows,runs[target]])
		{
			keys(v,["first","second"]);assert.deepEqual(v.first,v.second);keys(v.first,["ordinary","reviewed"]);
		}
		const refs=author.rows.first;
		for(const k of ["tree","receipt","archive"])assert.notEqual(refs.ordinary[k],refs.reviewed[k]);
		for(const route of ["ordinary","reviewed"])
		{
			const r=runs[target].first[route];hash(r.manifest);
			for(const k of ["archive","receipt","binding"])assert.equal(r[k],refs[route][k]);
			for(const k of ["tree","receipt","archive","binding"])hash(refs[route][k]);
			assert.deepEqual([r.caller,r.unchangedExecutables],[nativeDialsCallers[target],true]);successful(r.buildTree);
			if(occupied)
			{
				assert.deepEqual(r.occupied,r.relocated);
				for(const via of ["pkg","config"])successful(r.occupied[via]);
			}
			for(const stage of ["installed","relocated"])
			{
				keys(r[stage],["config","pkg"]);
				for(const via of ["pkg","config"])
				{
					const x=r[stage][via];assert.ok(Array.isArray(x.search));
					if(x.exit===127)
					{
						keys(x,["exit","missing","search"]);assert.ok(Object.hasOwn(r.buildTree.selected,"lib/"+x.missing));
						failures.push({target,route,via,stage,missing: x.missing});
					}
					else
					{
						successful(x);assert.deepEqual(x.selected,r.buildTree.selected);
						if(stage==="relocated"&&!portableSearch(x.search))failures.push({target,route,via,stage,reason: "nonportable-search"});
					}
					assert.deepEqual(x.search,r.installed[via].search);
				}
			}
		}
	}
	return {status: failures.length?"blocked":"passed",failures};
}

/**
 * Attach the four already-missing signature positions to their frozen diagnosis without crediting them.
 *
 * @param raw - Checked-in, exact archive replay.
 */
export function frozenNativeDials(raw)
{
	const pin="1a4f89ade3d2eeb7407b79185b2788622e97f1e6de263f59c239d3a1cade003b";assert.equal(sha256(raw),pin);
	const r=JSON.parse(raw);assert.deepEqual([r.schemaVersion,r.scope,r.builds.c.candidate],[1,"native-synchronous-cursor-deployment",corpusCandidate]);
	const result=nativeDialsVerdict(r.builds,r.runs);assert.deepEqual(result,{status: r.status,failures: r.failures});
	assert.equal(result.status,"blocked");assert.equal(result.failures.length,12);
	const affectedPositions=["c","cpp"].flatMap(t=>["ordinary-source","reviewed-ir"].map(p=>t+"/iterator/"+p+"/signature"));
	return {receipt: "native-dials-deployment",sha256: pin,affectedPositions,contributesInstalledRows: 0,...result};
}
