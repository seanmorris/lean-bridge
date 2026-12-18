/** @file Independent checks over the original Dials uploads and the fresh consumer measurements. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {dialsRoutes,perlDialsReviewSha} from "./candidate-dials.mjs";
import {checkPerlCursorObservation,perlCursorTrees} from "./candidate-perl-immediate.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {checkProofPerlTrace} from "./candidate-perl-proof-install-check.mjs";

const hash=v=>sha256(canonicalJson(v)),keys=(v,n)=>assert.deepEqual(Object.keys(v).sort(),[...n].sort());
const roles=["Runtime","Dials"],matrix=perlProofConfigs.flatMap(c=>perlProofModes.map(m=>[c,m]));

/**
 * Bind the full ordered matrix to terminal producer events, never to a synthesized summary.
 *
 * @param c - Parsed control comparison.
 * @param verifier - Independently pinned producer commit.
 * @param sources - Independently restaged candidate inputs.
 * @param events - Original producer job messages, in order.
 */
export function checkCursorControl(c,verifier,sources,events)
{
	assert.match(verifier,/^[0-9a-f]{40}$/u);
	assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.sources],[1,corpusCandidate,verifier,sources]);
	keys(c.tools,perlProofConfigs);Object.values(c.tools).forEach(h=>assert.match(h,/^[0-9a-f]{64}$/u));
	assert.equal(new Set(Object.values(c.tools)).size,4);assert.deepEqual(c.trials.map(t=>t.pass),["first","second"]);
	assert.deepEqual(c.trials[0].facts,c.trials[1].facts);
	const expected=[],rows=[];
	for(const {pass,facts,installs} of c.trials)
	{
		keys(facts,dialsRoutes);keys(installs,dialsRoutes);
		for(const route of dialsRoutes)
		{
			const f=facts[route];assert.deepEqual([f.tree,f.ir],[perlCursorTrees[route],perlDialsReviewSha]);keys(f.packs,roles);
			expected.push(pass+"/"+route+" verified CPAN cursor handoff "+hash(f));
			assert.deepEqual(installs[route].map(t=>[t.configuration,t.mode]),matrix);
			for(const row of installs[route])
			{
				const loc=[pass,route,row.configuration,row.mode].join("/");
				expected.push(loc+" exercised cold and relocated CPAN cursors "+hash(row));rows.push({loc,pass,route,row});
			}
		}
	}
	expected.push("Verified CPAN Dials on both author routes and all four ABIs in both modes "+hash(c));
	assert.deepEqual(events.filter(l=>/^(?:first|second)\/|^Verified CPAN Dials on both author routes/u.test(l)),expected);
	return rows;
}

/**
 * Validate one install independently from its archive hashes, ABI and role-specific XS traces.
 *
 * @param row - Cold and relocated results.
 * @param traces - Both original install receipts and traces, read from disk.
 * @param files - Measured file sizes and digests under the installation prefix.
 * @param expected - Configuration, mode, executable digest and authenticated archive components.
 */
export function checkCursorInstall(row,traces,files,expected)
{
	const {configuration,mode,executable,components}=expected;
	assert.ok(perlProofConfigs.includes(configuration)&&perlProofModes.includes(mode));assert.match(executable,/^[a-f0-9]{64}$/u);
	assert.deepEqual([row.configuration,row.mode,row.interpreter.configuration,row.interpreter.executableSha256],[configuration,mode,configuration,executable]);
	const identity=row.interpreter.identity;assertCheckedRecordPerlIdentity(configuration,identity);
	keys(traces,roles);keys(row.evidence,roles);keys(components,roles);assert.equal(row.files,hash(files));
	for(const role of roles)
	{
		const {manifest,sha,loader}=components[role],{trace,installation}=traces[role];
		assert.equal(manifest.module,"LeanBridge::"+role);assert.match(sha,/^[0-9a-f]{64}$/u);
		assert.ok(Object.hasOwn(files,"lib/perl5/"+identity.archname+"/LeanBridge/"+role+"/install-receipt.json"));
		if(role==="Runtime")assert.equal(loader,undefined);else assert.ok(Buffer.isBuffer(loader));
		checkProofPerlTrace({manifest,installation,trace,files,identity,mode,cursorLoader: loader});
		assert.deepEqual(row.evidence[role],{archive: sha,operation: trace.operation,receipt: hash(installation),trace: hash(trace),xs: installation.outputSha256});
	}
	assert.deepEqual(row.cold,row.relocated);keys(row.cold,["observation","modes"]);
	assert.deepEqual(row.cold.modes,{iterate: "iterate passed\n",fork: "fork passed\n",shutdown: "shutdown passed\n"});
	return {modes: row.cold.modes,observation: checkPerlCursorObservation(row.cold.observation,identity.archname,files)};
}
