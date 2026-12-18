/** @file Direct scalar (not callback) evidence, separately for all four interpreter builds and both XS delivery modes. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {adaptSubtypeCaller,checkSubtypePair,subtypeInputs} from "./candidate-direct-subtype.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
export const perlSubtypeHosts={perl: {target: "cpan",caller: "perl.pl",boundary: "boundary.pl"}};
export const perlSubtypeSettings={cpan: {module: "LeanBridge::StructuralSubtypes",version: "1.000"}};
export const perlSubtypePins={sources: "bd1cfb8a409c90bad7847133f770812c944a193b445c61befc6f6c1cee1f32e5"
	, trees: {
		"ordinary-source": "2b07c5ec71950eaadd1f1e6f7f6f36c560ca5e0f137c0cecec1b64618f39170a"
		, "reviewed-ir": "f1aad3d5c927d67fba4b30f3574cc4f072bbeffef921ed60ab4a788804b7ea94"}};
/**
 * Read the source and client identities for the Perl Subtype fixture.
 *
 * @param cwd - Working directory of the source checkout.
 */
export const perlSubtypeInputs=cwd=>subtypeInputs(cwd,perlSubtypeHosts,["structural-subtype-perl-fixture","checked-record-perl-install","perl-relocated-consumer"]);
/**
 * Extract Subtype results for the selected interpreter and author route.
 *
 * @param profile - Selected host and toolchain profile.
 * @param client - Downstream application under test.
 * @param inputs - Pinned source files and tool inputs.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export function perlSubtypeObserved(profile,client,inputs,route)
{
	assert.equal(profile,"perl");assert.ok(["ordinary-source","reviewed-ir"].includes(route));
	const expected=[inputs.client.perl,inputs.bounds.perl].map(b=>sha256(adaptSubtypeCaller(b,route)));
	assert.deepEqual(client.installs.map(r=>[r.configuration,r.mode]),perlProofConfigs.flatMap(c=>perlProofModes.map(m=>[c,m])));
	const observations=client.installs.map(r=>{
		assert.deepEqual([r.caller,r.probe],expected);assert.deepEqual(r.cold,r.relocated);assert.equal(r.cold.length,2);
		assert.equal(r.checks,checkSubtypePair(r.cold.map((v,i)=>[v,r.relocated[i]])));
		for(const role of ["component","runtime"])
{
			assert.match(client[role],/^[a-f0-9]{64}$/u);assert.equal(r.traces[role].archive,client[role]);
			assert.equal(r.traces[role].operation,r.mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only");
}
		return {configuration: r.configuration,mode: r.mode,checks: r.checks,cold: r.cold,relocated: r.relocated};
	});
	assert.notEqual(client.component,client.runtime);return {component: client.component,runtime: client.runtime,observations};
}
