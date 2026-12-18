/** @file Bind by-name installs for nullable values to the actual release selected on each route. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {successorScriptingNullPositions} from "./successor-scripting-null-positions.mjs";
import {checkFreshScriptingNull} from "./repaired-scripting-null-installs.mjs";

const previous="1240934f7863deb905896dc0122e15720db7180f71d1cb73a2dbde991a7b9476";
const controlPins={ordinary: "76018b986a6a493a0346f2b85c2b6afa6120a86b074dbc13b1fe6c9e0f59dc72",reviewed: "2fb17b1fdf62cc96dedede839a5abdb1752fe1fe579e472d8d6c73d34f3991d6"};
const uploads={
	ordinary: {id: 16633349511,bytes: 153243697,digest: "sha256:8c77642ecdbb0cd1222b24d48a96622505dafaec152bfbe9b6e05be7d69045cd"}
	, reviewed: {id: 16634005458,bytes: 153283814,digest: "sha256:21331bf214128a6087ed5b34dada0835d6f682b38ccf3ff9a33a54899ff601d9"}
};
/**
 * An earlier named install validates the independent consumer but cannot qualify a newer package.
 *
 * @param earlier - Historical hosted receipt bytes.
 * @param route - Requested ordinary or reviewed input.
 * @param c - Historical independent installations on this route.
 */
export function checkHistoricalScriptingNull(earlier,route,c)
{
	assert.equal(sha256(earlier),previous);assert.ok(Object.hasOwn(uploads,route));const old=JSON.parse(earlier);
	successorScriptingNullPositions(old);const v=old.rows.find(v=>v.route===route);
	assert.deepEqual([c.scope,c.route,c.parent,c.upload,c.comparison],["historical-stock-scripting-host-null",route,previous,old.hosted.uploads[route],v.comparison]);
	checkFreshScriptingNull(v,c.fresh);
}
/**
 * Match both full release identities and independently replayed public calls across all interpreter and install variants.
 *
 * @param earlier - Earlier hosted receipt.
 * @param controls - Raw bytes of the independent earlier route controls.
 * @param r - Repaired receipt including stock installs and four real builds.
 * @param existing - Already counted positions.
 */
export function repairedScriptingNullPositions(earlier,controls,r,existing)
{
	const old=JSON.parse(earlier);
	assert.deepEqual(r.hosted,{run: 49012648639,job: 150755356199,attempt: 1,conclusion: "success",uploads});
	assert.equal(r.log,"404fceb4500b7eefb061c5ba2fbe5f64a37e773caaaa90cc7cce69e1f0edf92b");
	const ids=successorScriptingNullPositions(r,true);assert.deepEqual(ids,successorScriptingNullPositions(old));assert.ok(ids.every(k=>!existing.has(k)));
	const result=[];
	for(const [i,v] of r.rows.entries())
	{
		const p=old.rows[i],bytes=controls[v.route];assert.equal(sha256(bytes),controlPins[v.route]);checkHistoricalScriptingNull(earlier,v.route,JSON.parse(bytes));
		assert.deepEqual([v.route,v.inputs,v.reviewSha],[p.route,p.inputs,p.reviewSha]);
		for(const key of ["tree","binding","semantic"])assert.equal(v.builds[0][key],p.builds[0][key]);
		for(const host of ["python","ruby","perl"])
		{
			const observations=row=>(host==="ruby"?[row.runs.ruby]:row.runs[host]).map(w=>[w.caller,w.first,w.relocated,...host==="perl"?[w.configuration,w.mode,w.abi]:[]]);
			assert.deepEqual(observations(v),observations(p));
		}
		const archives=row=>[row.packages.python.archive,row.packages.ruby.archive,row.packages.perl.component.archive,row.packages.perl.runtime.archive];
		result.push({route: v.route,earlier: archives(p),repaired: archives(v)});
	}
	return {positions: ids,deliveries: result};
}
