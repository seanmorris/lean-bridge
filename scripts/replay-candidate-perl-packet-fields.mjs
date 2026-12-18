/** @file Fresh downstream runs against the *second* independently opened handoff, with no Lean. */
import assert from "node:assert/strict";
import {lstat,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {perlProofConfigs} from "./lib/candidate-perl-proof.mjs";
import {perlPacketInputs,perlPacketPins} from "./lib/candidate-perl-packet-fields.mjs";
import {runPerlPacketClient} from "./lib/candidate-perl-packet-clients.mjs";
import {checkPacketRecords,checkPacketTrial,openPacketOriginals,packetOrigin,packetSpec} from "./lib/candidate-perl-packet-replay.mjs";

const [checkout,out,...extra]=process.argv.slice(2);assert.ok(checkout&&out&&!extra.length);
const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));assert.equal(process.env.GITHUB_ACTIONS,"true");
await assert.rejects(lstat(process.env.LEAN_BRIDGE_LEAN_PREFIX),{code: "ENOENT"});
const hash=v=>sha256(canonicalJson(v)),origin=fetchCandidateTrialOrigin(packetSpec,packetOrigin),records={};let interpreters;
for(const [suite,pins] of Object.entries(perlPacketPins))
{
	const inputs=await perlPacketInputs(cwd,suite),{load}=inputs;assert.equal(hash(inputs.sources),pins.sources);assert.equal(hash(inputs.review),pins.review);
	const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{checkedRecordPerlExecutables}=await load("tests/helpers/checked-record-perl-install.mjs");
	const commands=checkedRecordPerlExecutables(JSON.stringify(Object.fromEntries(perlProofConfigs.map(c=>[c,join(process.env.GITHUB_WORKSPACE,".toolchains/perl",c,"bin/perl")]))));
	const tools=Object.fromEntries(await Promise.all(Object.entries(commands).map(async([k,p])=>[k,sha256(await readFile(p))])));
	if(interpreters)assert.deepEqual(tools,interpreters);else interpreters=tools;
	const groups={};records[suite]={};
	for(const route of packetSpec.groups)
	{
		const scratch=await mkdtemp(join(tmpdir(),"lb-perl-packet-replay-"));
		try
		{
			const author=join(scratch,"reference"),config=await inputs.configure(author,route);
			assert.equal((await inspectLeanProject(author)).sourceTreeSha256,pins.trees[route]);await rm(author,{recursive: true});await assert.rejects(lstat(author),{code: "ENOENT"});
			const a=origin.uploads[suite+"-"+route];records[suite][route]=await withBoundedCandidateArchive(a,null,256,async root=>{
				const {group,release,packages,originals,opened,receipt}=await openPacketOriginals(suite,route,root,origin,inputs,config);
				const fresh=await runPerlPacketClient({
					profile: "perl"
					, load
					, packages: receipt.packages
					, handoff: join(root,"second-handoff")
					, records: join(scratch,"records")
					, source: inputs.client.perl
					, bounds: inputs.bounds.perl},suite,commands,inputs);
				const t={route,pass: "fresh",release,clients: {perl: fresh}},freshPackages={...packages,interpreters};
				const checked=checkPacketTrial(suite,t,route,"fresh",release,freshPackages,inputs);
				assert.equal(checked.semantic,group.trials[0].semantic);await checkPacketRecords(suite,t,scratch,opened,inputs,freshPackages);
				groups[route]=hash(group);return {upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest},group,release,packages,originals,fresh};
			});
			console.log(suite+"/"+route+": authenticated both CPAN handoffs and reran all eight installed callers");
		}finally
		{await rm(scratch,{recursive: true});}
	}
	assert.equal(hash(groups),origin.comparison[suite]);
}
const raw=canonicalJson({schemaVersion: 1,scope: "installed-cpan-packet-fields",candidate,producer: packetSpec.verifier,hosted: origin.hosted,comparison: origin.comparison,log: origin.log,records,interpreters});
await writeFile(out,raw,{flag: "wx"});console.log("Verified independent CPAN packet fields receipt "+sha256(raw));
