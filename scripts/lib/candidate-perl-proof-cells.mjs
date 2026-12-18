/** @file Join only the direct proof parameter and public signature observed by all Perl installations. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { assertCheckedRecordPerlIdentity } from "../../tests/helpers/checked-record-perl-install.mjs";
import { perlProofBoundarySha256,perlProofConfigs,perlProofModes } from "./candidate-perl-proof.mjs";

/**
 * Require all sixteen observed installations before registering either public proof position.
 *
 * @param exact - Already qualified positions.
 * @param ledger - Pinned release and supplemental receipt.
 * @param read - Read a committed JSON receipt.
 */
export function addPerlProofCells(exact,ledger,read)
{
	const bytes=read("perl-proof-four-abi"), pin=ledger.perlProof; assert.equal(sha256(bytes),pin.sha256);
	const ctrl=read("proof-refusal-control"); assert.equal(sha256(ctrl),"b6317f6e59b1e1ac7ace96b74c526c95c631337805b83e858887992cd6a04868");
	assert.equal(JSON.parse(ctrl).candidate,ledger.candidate);
	const r=JSON.parse(bytes); assert.equal(r.scope,"installed-four-abi-perl-proof-parameter-and-signature");
	assert.equal(r.candidate,ledger.candidate); assert.equal(r.verifier,"19d0c8f38680a03626a7e5b2441d6203f041c7f6");
	assert.deepEqual([r.hosted.runId,r.hosted.job.id,r.hosted.artifact.id],[48018021590,147311780489,16147964953]);
	assert.equal(r.hosted.artifact.sha256,"81376baba78f31be114d95c05672bc41a12ff6f1c895c8d14eab94283b341f83");
	assert.equal(r.caller,"082d5d3c9c31faf3b851af167c6eb684d17e17c80346cf6e0eda20e26c50d348");
	assert.deepEqual(r.routes.map(x=>x.route),["ordinary","reviewed"]); const tools=new Map();
	for(const {route,build,verified,installs,receipt} of r.routes)
	{
		assert.deepEqual(verified,{route,profile: "perl",producerCommit: r.candidate,checks: 1005,executions: 2,rejectedProofArguments: 1});
		assert.deepEqual([build.erasedProofs,build.runtimeParameters,build.packageSetReceiptSha256],[2,1,receipt]);
		assert.deepEqual(installs.map(i=>[i.configuration,i.mode]),perlProofConfigs.flatMap(c=>perlProofModes.map(m=>[c,m])));
		const archives=Object.entries(build.archives); assert.equal(archives.length,2);
		for(const {configuration,mode,interpreter,first,relocated,extra,traces,caller,probe} of installs)
		{
			assertCheckedRecordPerlIdentity(configuration,interpreter.identity); assert.equal(interpreter.configuration,configuration);
			assert.match(interpreter.executableSha256,/^[a-f0-9]{64}$/u);
			if(tools.has(configuration)) assert.equal(tools.get(configuration),interpreter.executableSha256); else tools.set(configuration,interpreter.executableSha256);
			assert.deepEqual([first,relocated,extra,caller,probe],["direct-proof-perl:1005\n",true,"bounds:3,arity:1,recovery:42\n",r.caller,perlProofBoundarySha256]);
			for(const [role,distribution] of [["component","DirectProofErasure"],["runtime","Runtime"]])
			{
				const a=archives.filter(([p])=>p.startsWith("archives/LeanBridge-"+distribution+"-")); assert.equal(a.length,1);
				assert.equal(traces[role].archive,a[0][1]); assert.equal(traces[role].operation,mode==="build-xs" ? "generated-xs-only" : "prebuilt-xs");
				for(const k of ["receipt","trace","archive"]) assert.match(traces[role][k],/^[a-f0-9]{64}$/u);
			}
		}
	}
	assert.equal(new Set(tools.values()).size,4);
	for(const route of ["ordinary-source","reviewed-ir"]) for(const position of ["parameter","signature"])
	{
		const id=["perl","proof",route,position].join("/"); assert.ok(!exact.has(id));
		exact.set(id,{evidence: "perl-proof-four-abi",voComment: pin.voComment});
	}
}
