/** @file Replay the authenticated first-attempt CLR packet run without an SDK or a local build. */
import assert from "node:assert/strict";
import {realpath,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {suites,passes,clrPacketVerifier as verifier,clrPacketIds,clrPacketOrigin as spec,clrPacketOriginals,replayClrPacketBuild,replayClrPacketControls} from "./lib/candidate-nuget-packet-replay.mjs";
const [checkout,out,...extra]=process.argv.slice(2);assert.ok(checkout&&out&&!extra.length);
const cwd=await realpath(checkout),origin=fetchCandidateTrialOrigin(spec,clrPacketIds),records={},uploads={};
const inspect=(k,f)=>{const a=origin.uploads[k];uploads[k]={id: a.id,digest: a.digest,bytes: a.size_in_bytes};return withBoundedCandidateArchive(a,null,spec.uploads[k][1],f);};
for(const s of suites)
{
	const sources=await clrPacketOriginals(cwd,s),originals={};let rows;
	for(const [i,p] of passes.entries())
	{
		const b=await inspect(s+"-"+p,root=>replayClrPacketBuild(root,s));const sha=sha256(canonicalJson(b.rows));assert.equal(sha,origin.builds[s].packet[i]);
		if(i===0)rows=b.rows;else assert.deepEqual(b.rows,rows);originals[p]=b.original;
		console.log("Verified original CLR "+s+"/"+p+" NuGet packages and runtime launches");
	}
	const comparison=await inspect(s+"-control",root=>replayClrPacketControls(root,s,rows,originals));assert.equal(comparison,origin.comparison[s]);
	records[s]={rows,originals,sources,comparison};
}
const raw=canonicalJson({schemaVersion: 1,scope: "installed-nuget-packet-members",candidate,verifier,log: origin.log,hosted: {...origin.hosted,uploads},suites: records});
await writeFile(out,raw,{flag: "wx"});console.log("Verified CLR packet member receipt "+sha256(raw));
