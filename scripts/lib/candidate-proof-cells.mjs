/** @file Qualify only the erased direct argument and public signature of the installed package. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { directProofErasureHostedLanes } from "../../tests/helpers/direct-proof-erasure-hosted-archive.mjs";
import { candidateProofId } from "./candidate-proof-jobs.mjs";
import { checkProofLanguage } from "./candidate-proof-languages.mjs";
import { checkDotnetProof } from "./candidate-proof-dotnet.mjs";
import { checkProofPythonRoute } from "./candidate-proof-python.mjs";
import { checkProofArchiveCells } from "./candidate-proof-archive-cells.mjs";

/**
 * The compiler refusal control is a prerequisite, never an installed position.
 * Every accepted lane also needs its own authenticated bytes and installed callers.
 *
 * @param exact - Previously qualified positions.
 * @param ledger - Candidate and per-lane replay receipt pins.
 * @param read - Compact receipt reader.
 */
export function addDirectProofCells(exact,ledger,read)
{
	const bytes=read("proof-refusal-control"); assert.equal(sha256(bytes),"b6317f6e59b1e1ac7ace96b74c526c95c631337805b83e858887992cd6a04868");
	const control=JSON.parse(bytes);
	assert.equal(control.candidate,ledger.candidate); assert.equal(control.scope,"compiler-control-no-host-cells");
	assert.equal(control.hosted.run,candidateProofId);
	for(const pin of ledger.directProof)
	{
		const archiveReplay=["managed-jvm","wit","php"].includes(pin.key);
		assert.ok(archiveReplay || ["npm","native","language-ruby","language-rust","language-python","managed-dotnet"].includes(pin.key),"New host profiles require review of their installed callers and toolchains");
		const lane=directProofErasureHostedLanes.find(l=>l.key===pin.key), raw=read("direct-proof-"+pin.key);
		assert.equal(sha256(raw),pin.sha256);
		const r=JSON.parse(raw); assert.equal(r.candidate,ledger.candidate); assert.equal(r.key,pin.key);
		assert.equal(r.scope,"installed-direct-proof-parameter-and-signature");
		assert.deepEqual([r.hosted.run,r.hosted.attempt,r.hosted.workflow],[control.hosted.run,control.hosted.attempt,control.hosted.workflow]);
		assert.equal(r.hosted.name,lane.job); assert.equal(r.hosted.job,pin.job);
		assert.deepEqual([r.artifact.id,r.artifact.digest,r.artifact.name],[pin.upload,pin.digest,lane.artifactPrefix+"-"+ledger.candidate]);
		assert.deepEqual(r.profiles,lane.profiles); assert.deepEqual(r.routes.map(x=>x.route),["ordinary","reviewed"]);
		if(pin.key==="language-python" || archiveReplay)
		{
			const {verifier,hosted,receipt,log}=r.supplement;
			assert.deepEqual([verifier,hosted.runId,hosted.job.id,hosted.artifact.id,hosted.artifact.apiDigest],pin.supplement);
			const replay=archiveReplay ? "proof-archives" : "python-proof";
			assert.equal(hosted.event,"create"); assert.equal(hosted.workflow,".github/workflows/candidate-"+replay+".yml");
			assert.equal(hosted.repository,"seanmorris/lean-bridge"); assert.equal(hosted.artifact.name,"candidate-"+replay+"-"+ledger.candidate+"-"+verifier);
			for(const hash of [receipt,log]) assert.match(hash,/^[a-f0-9]{64}$/u);
			if(!archiveReplay) assert.deepEqual(r.routes[0].python.rows.map(p=>[p.version,p.interpreter]),r.routes[1].python.rows.map(p=>[p.version,p.interpreter]));
		}
		for(const row of r.routes)
		{
			const identity={route: row.route,producerCommit: ledger.candidate,profiles: r.profiles};
			assert.deepEqual([row.build.erasedProofs,row.build.runtimeParameters],[2,1]);
			if(archiveReplay) checkProofArchiveCells(pin.key,row,ledger.candidate);
			else if(pin.key==="native")
			{
				assert.deepEqual(row.verified,{...identity,checks: 2010,executions: 4,rejectedProofArguments: 2});
				assert.equal(row.receipt,row.build.packageSetReceiptSha256);
				assert.deepEqual(Object.keys(row.build.archives),r.profiles.map(p=>"archives/directprooferasure-1.0.0-"+p+".tar.gz"));
				for(const hash of Object.values(row.build.archives)) assert.match(hash,/^[a-f0-9]{64}$/u);
			}
			else if(pin.key==="managed-dotnet")
			{
				assert.deepEqual(row.verified,{...identity,group: "dotnet",checks: 1005,executions: 2,rejectedProofArguments: 1});
				assert.equal(row.receipt,row.build.packageSetReceiptSha256); checkDotnetProof(row.dotnet,row.build,row.route);
			}
			else if(pin.key.startsWith("language-"))
			{
				const profile=lane.profile;
				assert.deepEqual(row.verified,{route: row.route,producerCommit: ledger.candidate,profile,checks: 1005,executions: 2,rejectedProofArguments: 1});
				assert.equal(row.receipt,row.build.packageSetReceiptSha256);
				if(profile==="python") checkProofPythonRoute(row.python,row.route,row.build);
				else
				{
					checkProofLanguage(profile,row.language);
					assert.deepEqual(Object.keys(row.build.archives),[row.language.archive]); assert.match(row.build.archives[row.language.archive],/^[a-f0-9]{64}$/u);
				}
			}
			else
			{
				assert.deepEqual(row.verified,{...identity,checks: 1005,executions: 2,rejections: 4,browserProfiles: 3});
				const ts=row.typescript; assert.equal(ts.sourceSha256,"2c4b6f4c9f0ee80feac7cd82a9ba7ef9c557b7b630eeeb014c39952af69511c9");
				assert.match(ts.emittedSha256,/^[a-f0-9]{64}$/u); assert.match(ts.compilerSha256,/^[a-f0-9]{64}$/u);
				assert.deepEqual(ts.result,{arity: 1,values: [0,1,2147483647,4294967295],rejected: 4,recovered: 42});
				assert.deepEqual([ts.receiptSha256,ts.component,ts.runtime],[row.receipt,row.build.componentArchiveSha256,row.build.runtimeArchiveSha256]);
				assert.equal(row.receipt,row.build.receiptSha256);
			}
			for(const profile of r.profiles) for(const pos of ["parameter","signature"])
			{
				const id=[profile,"proof",row.route==="ordinary" ? "ordinary-source" : "reviewed-ir",pos].join("/");
				assert.ok(!exact.has(id),id); exact.set(id,{evidence: "direct-proof-"+pin.key,voComment: pin.voComment});
			}
		}
	}
}
