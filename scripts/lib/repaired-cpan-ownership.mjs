/** @file Attribute direct Perl callbacks and closures to the same installed callers used in the CPAN qualification. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {directIdentityPositions,identityRoutes} from "./candidate-callable-identity.mjs";
import {checkFreshCpanInstall} from "./repaired-cpan-deliveries.mjs";
import {successorPerlCorpusLane} from "./successor-perl-corpus.mjs";
/**
 * Check both compiled models, and every ABI/mode's independently relocated caller, against the original contract.
 *
 * @param prior - Original direct-call evidence, including the two independently authored Perl routes.
 * @param r - Repaired Perl callable suite after the full duplicate-build and archive checks.
 */
export function repairedCpanOwnershipCases(prior,r)
{
	assert.equal(sha256(prior),"7aa077c3956268007445f72d724a81aff27ce1f8a70e95ac39bc907554b061b0");const old=JSON.parse(prior).cases["perl-callables"];
	const lane=successorPerlCorpusLane("perl-callables",r.hosted.run,r.hosted.job,true);
	assert.deepEqual([r.suite,r.candidate,r.verifier,r.scope,r.hosted.attempt,r.hosted.conclusion],["perl-callables",lane.artifactProduct,lane.verifier,lane.scope,1,"success"]);
	assert.deepEqual(Object.keys(r.ownership).sort(),identityRoutes);assert.deepEqual(r.rows.map(row=>row.path),identityRoutes);const ids=[];
	for(const [i,row] of r.rows.entries())
	{
		const route=row.path,earlier=old.routes[i],v=r.ownership[route];assert.deepEqual([v.binding,v.caller,v.contract],[row.binding,r.caller,directIdentityPositions]);
		assert.deepEqual([earlier.path,earlier.contract,earlier.callers.perl.source],[route,v.contract,v.caller]);assert.equal(row.installs.length,8);
		assert.deepEqual(row.installs.map(x=>x.stdout),earlier.callers.perl.stdout);assert.equal(r.fresh[route].length,8);
		for(const [j,f] of r.fresh[route].entries())checkFreshCpanInstall(r.suite,r.caller,row,j,f);
		for(const [shape,{position}] of Object.entries(v.contract))ids.push(["perl",shape,route,position].join("/"));
	}
	assert.deepEqual(ids.sort(),old.positions);return ids;
}
