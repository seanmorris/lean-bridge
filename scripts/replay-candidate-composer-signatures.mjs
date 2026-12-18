/** @file Read original Actions uploads serially; no PHP/Lean compiler or Composer installation needed. */
import assert from "node:assert/strict";
import {realpath,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {composerInputs,phpHash} from "./lib/candidate-composer-signatures.mjs";
import {composerDependency} from "./lib/candidate-composer-package-replay.mjs";
import {encodeComposerTrial,decodeComposerTrial} from "./lib/candidate-composer-trial-pool.mjs";
import {composerHostIds,composerHostSpec,phpVerifier,replayComposerRoute} from "./lib/candidate-composer-signature-replay.mjs";
const [checkout,output,...rest]=process.argv.slice(2);assert.ok(checkout&&output&&!rest.length);
const origin=fetchCandidateTrialOrigin(composerHostSpec,composerHostIds),cwd=await realpath(checkout),suites={},uploads={},pool={},used=new Set();
for(const id of Object.keys(composerHostSpec.batches))
{
	const inputs=await composerInputs(cwd,id),dep=await composerDependency(inputs.load),routes={},groups={};
	for(const route of composerHostSpec.groups)
	{
		const k=id+"-"+route,a=origin.uploads[k];uploads[k]={upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
		const {group,records}=await withBoundedCandidateArchive(a,null,220,root=>replayComposerRoute(root,id,route,origin,inputs,dep));
		const trials={};for(const p of ["first","second"])
		{
			trials[p]=encodeComposerTrial(records[p].trial,pool);assert.deepEqual(decodeComposerTrial(trials[p],pool,used),records[p].trial);
		}
		routes[route]={group,pkg: records.first.pkg,trials};
		groups[route]=phpHash(group);console.log("Verified "+k+" both original Composer handoffs");
	}
	assert.equal(phpHash(groups),origin.comparison[id]);assert.notEqual(routes["ordinary-source"].pkg.receipt,routes["reviewed-ir"].pkg.receipt);
	suites[id]=routes;
}
assert.deepEqual([...used].sort(),Object.keys(pool).sort());
const raw=canonicalJson({schemaVersion: 1,scope: "installed-native-php-signatures",candidate,verifier: phpVerifier,hosted: {...origin.hosted,uploads},log: origin.log,comparison: origin.comparison,suites,pool});
await writeFile(output,raw,{flag: "wx"});console.log("Verified PHP signature receipt "+sha256(raw));
