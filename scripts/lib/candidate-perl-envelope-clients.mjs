/** @file Use the public packaged caller, not the private XS probe in the compiler's conversion tests. */
import assert from "node:assert/strict";
import {lstat,readFile,realpath,rename,writeFile} from "node:fs/promises";
import {join,relative} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {perlProofConfigs,perlProofModes,runVerifiedPerlInstall} from "./candidate-perl-proof.mjs";
import {perlFinArchives} from "./candidate-perl-direct-fin.mjs";
import {perlEnvelopeObservation} from "./candidate-perl-envelope.mjs";
/**
 * Prepare the Perl envelope caller for this release.
 *
 * @param client - Downstream application under test.
 * @param inputs - Pinned source files and tool inputs.
 */
export function perlEnvelopeClient(client,inputs)
{
	assert.notEqual(client.component,client.runtime);
	assert.deepEqual(client.installs.map(x=>[x.configuration,x.mode]),perlProofConfigs.flatMap(c=>perlProofModes.map(m=>[c,m])));
	const observations=client.installs.map(row=>{
		const {configuration,mode,cold,relocated}=row;assert.deepEqual(cold,relocated);
		assert.deepEqual([row.caller,row.setup,row.probe],[inputs.client.perl,inputs.setup,inputs.bounds.perl].map(b=>sha256(b)));
		for(const role of ["component","runtime"])
{
			assert.match(client[role],/^[a-f0-9]{64}$/u);
			assert.deepEqual([row.traces[role].archive,row.traces[role].operation],[client[role],mode==="build-xs"?"generated-xs-only":"prebuilt-xs"]);
}
		return {configuration,mode,...perlEnvelopeObservation(configuration,cold.result,cold.boundary)};
	});return {component: client.component,runtime: client.runtime,observations};
}
/**
 * Run the Perl envelope client and its boundary cases.
 *
 * @param options - Verified Perl packages, trial records and caller programs.
 * @param options.profile - Selected host and toolchain profile.
 * @param options.load - Load a helper from the immutable product checkout.
 * @param options.packages - Packages supplied to the installed application.
 * @param options.records - Recorded application trials.
 * @param options.handoff - Release handoff for the downstream application.
 * @param options.source - Source of the downstream client.
 * @param options.bounds - Expected boundary cases for the public client.
 * @param commands - Command set for the selected interpreter trials.
 * @param inputs - Pinned source files and tool inputs.
 */
export async function runPerlEnvelopeClient({profile,load,packages,records,handoff,source,bounds},commands,inputs)
{
	assert.equal(profile,"perl");const a=perlFinArchives(packages),installs=[];
	for(const configuration of perlProofConfigs)for(const mode of perlProofModes)
	{
		const command=commands[configuration];console.log("Envelope.tree: "+configuration+" "+mode);
		installs.push(await runVerifiedPerlInstall({load,command,configuration,mode,handoff,packages,caller: source,output: join(records,configuration,mode)},"LeanBridge::Recursive",
			async({root,env,runCopied})=>{
				await writeFile(join(root,"boundary.pl"),bounds,{flag: "wx"});await writeFile(join(root,"fixture.pl"),inputs.setup,{flag: "wx"});
				const invoke=async dir=>{
					const lib=join(dir,"installed/lib/perl5"),runtime={...env,PERL5LIB: lib};
					for(const [file,bytes] of [["boundary.pl",bounds],["consumer.pl",source],["fixture.pl",inputs.setup]])assert.deepEqual(await readFile(join(dir,file)),bytes);
					const call=async file=>{const v=await runCopied(command,[file],dir,runtime);assert.equal(v.stderr,"");return JSON.parse(v.stdout);};
					const result=await call("consumer.pl"),boundary=await call("boundary.pl");
					for(const k of ["api","runtime"])
{
						const f=boundary[k];assert.ok(f.startsWith(lib+"/"));assert.equal(await realpath(f),f);boundary[k]=relative(lib,f);
}
					return perlEnvelopeObservation(configuration,result,boundary);
				};
				const cold=await invoke(root),moved=root+"-relocated";await rename(root,moved);await assert.rejects(lstat(root),{code: "ENOENT"});
				const relocated=await invoke(moved);assert.deepEqual(cold,relocated);
				return {prefix: join(moved,"installed"),observation: {cold,relocated,setup: sha256(inputs.setup),probe: sha256(bounds)}};
			}
		));
	}
	const c={component: a.component.sha256,runtime: a.runtime.sha256,installs};perlEnvelopeClient(c,inputs);return c;
}
