/** @file Reinstall the archived CPAN Envelope on a runner without Lean. Do not rebuild the author. */
import assert from "node:assert/strict";
import {lstat,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {perlProofConfigs} from "./lib/candidate-perl-proof.mjs";
import {configurePerlEnvelope,perlEnvelopeInputs,perlEnvelopePins as pins} from "./lib/candidate-perl-envelope.mjs";
import {runPerlEnvelopeClient} from "./lib/candidate-perl-envelope-clients.mjs";
import {checkPerlEnvelopeTrial,openPerlEnvelopeOriginals,perlEnvelopeOrigin,perlEnvelopeSpec} from "./lib/candidate-perl-envelope-replay.mjs";
import {envelopeOriginAuthority,perlEnvelopeProducerAuthority,verifyPerlEnvelopeReceipt} from "./lib/candidate-perl-envelope-receipt.mjs";
const [checkout,out,...extra]=process.argv.slice(2);assert.ok(checkout&&out&&!extra.length);
const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));
const hash=v=>sha256(canonicalJson(v)),inputs=await perlEnvelopeInputs(cwd),{load}=inputs;
assert.equal(hash(inputs.sources),pins.sources);assert.equal(hash(inputs.review),pins.review);
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{checkedRecordPerlExecutables}=await load("tests/helpers/checked-record-perl-install.mjs");
if(out==="--preflight")
{console.log("Verified frozen CPAN Envelope replay callers and inputs");process.exit(0);}
assert.equal(process.env.GITHUB_ACTIONS,"true");assert.equal(process.env.LEAN_BRIDGE_LEAN_PREFIX,"/unavailable/candidate-lean");
await assert.rejects(lstat(process.env.LEAN_BRIDGE_LEAN_PREFIX),{code: "ENOENT"});
const commands=checkedRecordPerlExecutables(JSON.stringify(Object.fromEntries(perlProofConfigs.map(c=>[c,join(process.env.GITHUB_WORKSPACE,".toolchains/perl",c,"bin/perl")]))));
const interpreters=Object.fromEntries(await Promise.all(Object.entries(commands).map(async([k,p])=>[k,sha256(await readFile(p))])));
const origin=fetchCandidateTrialOrigin(perlEnvelopeSpec,perlEnvelopeOrigin),records={},groups={};
assert.equal(envelopeOriginAuthority(origin),perlEnvelopeProducerAuthority,"unexpected CPAN producer or uploads");
for(const route of perlEnvelopeSpec.groups)
{
	const scratch=await mkdtemp(join(tmpdir(),"lb-perl-envelope-replay-"));
	try
	{
		const author=join(scratch,"reference"),config=await configurePerlEnvelope(cwd,author,route,inputs.review);
		assert.equal((await inspectLeanProject(author)).sourceTreeSha256,pins.trees[route]);await rm(author,{recursive: true});await assert.rejects(lstat(author),{code: "ENOENT"});
		const a=origin.uploads[route];records[route]=await withBoundedCandidateArchive(a,null,256,async root=>{
			const pack=await openPerlEnvelopeOriginals(route,root,origin,inputs,config);
			const fresh=await runPerlEnvelopeClient({
				profile: "perl"
				, load
				, packages: pack.receipt.packages
				, handoff: join(root,"second-handoff")
				, records: join(scratch,"records")
				, source: inputs.client.perl
				, bounds: inputs.bounds.perl},commands,inputs);
			const t={route,pass: "fresh",release: pack.release,clients: {perl: fresh}},v=await checkPerlEnvelopeTrial(scratch,t,{route,pass: "fresh"},pack,inputs,interpreters);
			assert.equal(v.semantic,pack.group.trials[0].semantic);groups[route]=hash(pack.group);
			return {
				upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest}
				, group: pack.group
				, release: pack.release
				, packages: pack.packages
				, originals: pack.originals
				, fresh
				, runtimeModule: pack.opened.runtime.manifest.files["lib/LeanBridge/Runtime.pm"]};
		});
		console.log(route+": authenticated both CPAN Envelope builds and reran all eight installed field callers");
	}finally
	{await rm(scratch,{recursive: true});}
}
assert.equal(hash(groups),origin.comparison);
const receipt={
	schemaVersion: 1
	, scope: "installed-cpan-recursive-envelope-field"
	, candidate
	, producer: perlEnvelopeSpec.verifier
	, hosted: origin.hosted
	, comparison: origin.comparison,log: origin.log,records,interpreters};
verifyPerlEnvelopeReceipt(receipt);
const raw=canonicalJson(receipt);
await writeFile(out,raw,{flag: "wx"});console.log("Verified independent CPAN Envelope field receipt "+sha256(raw));
