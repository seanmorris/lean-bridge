/** Read original Actions uploads serially; no PHP/Lean compiler or Composer installation needed. */
import assert from "node:assert/strict";
import {realpath,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {composerInputs,phpHash} from "./lib/candidate-composer-signatures.mjs";
import {composerDependency} from "./lib/candidate-composer-package-replay.mjs";
import {composerHostIds,composerHostSpec,phpVerifier,replayComposerRoute} from "./lib/candidate-composer-signature-replay.mjs";
const [checkout,output,...rest]=process.argv.slice(2);assert.ok(checkout&&output&&!rest.length);
const origin=fetchCandidateTrialOrigin(composerHostSpec,composerHostIds),cwd=await realpath(checkout),suites={},uploads={};
for(const id of Object.keys(composerHostSpec.batches)){
	const inputs=await composerInputs(cwd,id),dep=await composerDependency(inputs.load),routes={},groups={};
	for(const route of composerHostSpec.groups){
		const k=id+"-"+route,a=origin.uploads[k];uploads[k]={upload:a.id,bytes:a.size_in_bytes,digest:a.digest};
		routes[route]=await withBoundedCandidateArchive(a,null,220,root=>replayComposerRoute(root,id,route,origin,inputs,dep));
		groups[route]=phpHash(routes[route].group);console.log("Verified "+k+" both original Composer handoffs");
	}
	assert.equal(phpHash(groups),origin.comparison[id]);assert.notEqual(routes["ordinary-source"].records.first.pkg.receipt,routes["reviewed-ir"].records.first.pkg.receipt);
	suites[id]=routes;
}
const raw=canonicalJson({schemaVersion:1,scope:"installed-native-php-signatures",candidate,verifier:phpVerifier,hosted:{...origin.hosted,uploads},log:origin.log,comparison:origin.comparison,suites});
await writeFile(output,raw,{flag:"wx"});console.log("Verified PHP signature receipt "+sha256(raw));
