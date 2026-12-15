/** @file Validate an offline CPAN application without counting a case on the strength of a build or an archive hash. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {perlPacketSpec} from "./candidate-perl-packet-fields.mjs";
import {checkPacketTrial} from "./candidate-perl-packet-replay.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./repaired-perl-owned-installs.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Compare the stock Perl Packet application with its original reference and inputs.
 *
 * @param r - Installation evidence for the selected release.
 * @param ref - Reference evidence for the original release.
 * @param inputs - Pinned source files and tool inputs.
 */
export function checkStockPacketApplication(r,ref,inputs)
{
	const {suite,route,release,packages,interpreters,client,entries,stock}=r,name="LeanBridge::"+perlPacketSpec(suite).module;
	assert.deepEqual([r.scope,r.image,route,release],["stock-cpan-packet-fields",perlOwnerAppImage,ref.group.route,ref.release]);
	// Package receipts may list the runtime first; both exact, distinct roles must still resolve.
	assert.deepEqual(entries.map(p=>p.role).sort(),["component","runtime"]);assert.deepEqual(stock.map(g=>g.abi),perlProofConfigs);
	for(const p of entries)
	{
		const origin=ref.packages[p.role];
		assert.deepEqual([p.target,p.ecosystem,p.name,p.version,p.artifacts,p.requires,p.runtimeIdentity],[
			"cpan","cpan",origin.name,origin.version
			, [release.archives[p.role]],origin.requires,origin.runtime]);
	}
	for(const [j,g] of stock.entries())
	{
		assert.deepEqual(g.tools,cpanResolverToolPins);assert.equal(g.resolutions.length,perlProofModes.length);
		for(const [k,mode] of perlProofModes.entries())
		{
			const row=client.installs[j*perlProofModes.length+k],v=g.resolutions[k];
			assert.deepEqual([row.configuration,row.mode,row.resolution],[g.abi,mode,hash(v)]);
			checkCpanResolution(v,entries,name,g.tools);
		}
	}
	assert.deepEqual(packages,{...ref.packages,interpreters: r.group.tools.executables});
	const fact=checkPacketTrial(suite,{route,pass: "stock",release,clients: {perl: client}},route,"stock",release,{...packages,interpreters},inputs);
	assert.deepEqual(r.trial,fact);assert.equal(fact.semantic,ref.group.trials[0].semantic);return fact;
}
