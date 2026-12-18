/** @file Inspect both sets of original wheel/gem/crate uploads without installing a compiler. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {realpath,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {portablePacketInputs,portablePacketRoutes as routes} from "./lib/candidate-portable-packet-inputs.mjs";
import {packetArtifacts,packetBuilds,packetControl,packetProducerSpec} from "./lib/candidate-portable-packet-replay.mjs";

const [checkout,verifier,r,j,out,...extra]=process.argv.slice(2),recursive=extra[0]==="--recursive-field";assert.ok(checkout&&out);assert.deepEqual(extra,recursive?["--recursive-field"]:[]);
assert.match(verifier,/^[0-9a-f]{40}$/u);const ids={run: Number(r),job: Number(j)},spec=packetProducerSpec(verifier,recursive);
const origin=fetchCandidateTrialOrigin(spec,ids),cwd=await realpath(checkout),uploads={},suites={};
const sourceRepo=process.env.LEAN_BRIDGE_PACKET_PRODUCER_CHECKOUT?await realpath(process.env.LEAN_BRIDGE_PACKET_PRODUCER_CHECKOUT):cwd;
if(sourceRepo!==cwd)assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd: sourceRepo,encoding: "utf8"}).trim(),verifier);
const hash=v=>sha256(canonicalJson(v));
const inspect=(key,fn)=>{const a=origin.uploads[key];uploads[key]={upload: a.id,bytes: a.size_in_bytes,digest: a.digest};return withBoundedCandidateArchive(a,null,spec.uploads[key][1],fn);};
for(const suite of Object.keys(spec.batches))
{
	const inputs=await portablePacketInputs(cwd,suite);
	for(const [p,d] of Object.entries(inputs.sources).filter(([p])=>p.startsWith("verifier:")))
	{
		assert.equal(sha256(execFileSync("git",["show",verifier+":tests/fixtures/candidate-portable-packets/"+p.slice(9)],{cwd: sourceRepo})),d);
	}
	const state=await inspect(suite+"-control",root=>packetControl(root,suite,inputs,verifier));
	const records={};
	for(const route of routes)
	{
		const trials=records[route]={};for(const [i,pass] of packetBuilds.entries())
		{
			const b=await inspect(suite+"-"+pass+"-"+route,root=>packetArtifacts(root,suite,route,pass,state,inputs));
			assert.equal(b.proof.semantic,origin.builds[suite][route][i]);trials[pass]={trial: b.trial,packages: b.packages};console.log("Verified "+suite+" "+route+" "+pass+" wheel, gem and crate");
		}
		assert.deepEqual(trials.first.packages,trials.second.packages);
	}
	const comparison=hash(Object.fromEntries(routes.map(s=>[s,hash(state.groups[s])])));assert.equal(comparison,origin.comparison[suite]);
	suites[suite]={groups: state.groups,records,comparison,fields: inputs.sites};
}
const raw=canonicalJson({schemaVersion: 1,candidate,verifier,scope: "installed-portable-packet-members",hosted: {...ids,attempt: 1,uploads},log: origin.log,suites});
await writeFile(out,raw,{flag: "wx"});console.log("Verified portable packet receipt "+sha256(raw));
