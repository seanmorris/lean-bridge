/** @file Independently install both authenticated CPAN distributions on each supported ABI, without Lean. */
import assert from "node:assert/strict";
import {lstat,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {adaptSubtypeCaller,checkSubtypePair,configureSubtype,subtypePins} from "./lib/candidate-direct-subtype.mjs";
import {perlSubtypeInputs,perlSubtypeObserved,perlSubtypePins,perlSubtypeSettings} from "./lib/candidate-perl-direct-subtype.mjs";
import {checkPerlTrialRecords} from "./lib/candidate-perl-direct-fin-replay.mjs";
import {openPerlSubtypeRoute,perlDirectSubtypeOrigin,perlDirectSubtypeSpec,checkedPerlSubtypeTrial} from "./lib/candidate-perl-subtype-replay.mjs";
import {perlProofConfigs,perlProofModes,runVerifiedPerlInstall} from "./lib/candidate-perl-proof.mjs";
const [checkout,out,...extra]=process.argv.slice(2);assert.ok(checkout&&out&&!extra.length);
const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));assert.equal(process.env.GITHUB_ACTIONS,"true");
await assert.rejects(lstat(process.env.LEAN_BRIDGE_LEAN_PREFIX),{code: "ENOENT"});
const hash=v=>sha256(canonicalJson(v)),inputs=await perlSubtypeInputs(cwd),{load}=inputs,origin=fetchCandidateTrialOrigin(perlDirectSubtypeSpec,perlDirectSubtypeOrigin);
assert.equal(hash(inputs.sources),perlSubtypePins.sources);assert.equal(hash(inputs.review),subtypePins.review);
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{checkedRecordPerlExecutables}=await load("tests/helpers/checked-record-perl-install.mjs");
const commands=checkedRecordPerlExecutables(JSON.stringify(Object.fromEntries(perlProofConfigs.map(c=>[c,join(process.env.GITHUB_WORKSPACE,".toolchains/perl",c,"bin/perl")]))));
const interpreters=Object.fromEntries(await Promise.all(Object.entries(commands).map(async([c,b])=>[c,sha256(await readFile(b))]))),records={},groups={};
for(const route of perlDirectSubtypeSpec.groups)
{
	const scratch=await mkdtemp(join(tmpdir(),"lb-cpan-direct-subtype-replay-"));
	try
	{
		const project=join(scratch,"reference"),config=await configureSubtype(cwd,project,route,inputs.review,perlSubtypeSettings);
		assert.equal((await inspectLeanProject(project)).sourceTreeSha256,perlSubtypePins.trees[route]);await rm(project,{recursive: true});
		const a=origin.uploads[route];records[route]=await withBoundedCandidateArchive(a,null,256,async root=>{
			const {group,release,packages,originals,opened,receipt}=await openPerlSubtypeRoute(root,route,origin,inputs,config);
			const source=adaptSubtypeCaller(inputs.client.perl,route),bounds=adaptSubtypeCaller(inputs.bounds.perl,route),handoff=join(root,"handoff");
			const client={route,component: packages.component.archive,runtime: packages.runtime.archive,installs: []};
			for(const configuration of perlProofConfigs)for(const mode of perlProofModes)
{
				const command=commands[configuration],output=join(scratch,"records",configuration,mode);
				const row=await runVerifiedPerlInstall({load,configuration,command,mode,handoff,packages: receipt.packages,caller: source,output},perlSubtypeSettings.cpan.module,async({root: original,env,runCopied,copiedCleanEnvironment})=>{
					await writeFile(join(original,"bounds.pl"),bounds,{flag: "wx"});const moved=original+"-fresh-relocated";
					const execute=async(d,e)=>{
						const outputs=[];for(const [n,s] of [["consumer.pl",source],["bounds.pl",bounds]])
{
							assert.deepEqual(await readFile(join(d,n)),s);const r=await runCopied(command,[n],d,e);assert.equal(r.stderr,"");outputs.push(r.stdout);
}return outputs;
					};
					const cold=await execute(original,env);await rename(original,moved);await assert.rejects(lstat(original),{code: "ENOENT"});
					const prefix=join(moved,"installed"),relocated=await execute(moved,{...copiedCleanEnvironment,PERL5LIB: join(prefix,"lib/perl5")});
					const checks=checkSubtypePair(cold.map((s,i)=>[s,relocated[i]]));
					return {prefix,observation: {cold,relocated,checks,probe: sha256(bounds)}};
				});
				client.installs.push(row);console.log(route+" "+configuration+" "+mode+": checked direct scalar after relocation");
}
			const t={route,pass: "fresh",release,clients: {perl: client}};
			checkedPerlSubtypeTrial(t,route,"fresh",release,{...packages,interpreters},inputs);await checkPerlTrialRecords(t,scratch,opened,sha256(source));
			for(const pass of ["first","second"])assert.deepEqual(perlSubtypeObserved("perl",client,inputs,route),perlSubtypeObserved("perl",originals[pass],inputs,route));
			groups[route]=hash(group);return {upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest},group,release,packages,originals,fresh: client};
		});
	}finally
	{await rm(scratch,{recursive: true});}
}
assert.equal(hash(groups),origin.comparison);
const raw=canonicalJson({schemaVersion: 1,scope: "installed-cpan-direct-subtype-inputs",candidate,producer: perlDirectSubtypeSpec.verifier,hosted: origin.hosted,comparison: origin.comparison,log: origin.log,records,interpreters});
await writeFile(out,raw,{flag: "wx"});console.log("Verified independent CPAN direct Subtype receipt "+sha256(raw));
