/** @file Run the two public signature clients with stock cpanm resolution and an absent original install directory. */
import assert from "node:assert/strict";
import {lstat,readFile,rename,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {perlFinArchives,perlFinSettings,perlFinOutput,perlDirectFinObserved} from "./candidate-perl-direct-fin.mjs";
import {portableFinOutput} from "./candidate-direct-fin-portable.mjs";
import {perlProofModes,runVerifiedPerlInstall} from "./candidate-perl-proof.mjs";
import {perlSignatureObserved,perlSignatureSpec} from "./candidate-perl-signatures.mjs";
import {checkPerlProofClient,perlProofOriginalOutput,repairedPerlProofBoundaryOutput} from "./repaired-perl-proof-inputs.mjs";
/**
 * Select the stock Perl signature specification.
 *
 * @param suite - Selected application or signature suite.
 */
export const stockPerlSignatureSpec=suite=>suite==="proof"?{module: "LeanBridge::DirectProofErasure",checks: 1005,original: perlProofOriginalOutput,boundary: repairedPerlProofBoundaryOutput}:suite==="direct-fin"?{module: perlFinSettings.cpan.module,checks: 2024,original: perlFinOutput,boundary: portableFinOutput}:perlSignatureSpec(suite);
/**
 * Exercise the Perl signature suite with the selected interpreter commands.
 *
 * @param options - Inputs and settings for the selected operation.
 * @param suite - Selected application or signature suite.
 * @param commands - Command set for the selected interpreter trials.
 * @param inputs - Pinned source files and tool inputs.
 */
export async function runStockPerlSignature(options,suite,commands,inputs)
{
	const {records,load,packages,handoff,source,bounds,resolveComponent,configurations}=options,s=stockPerlSignatureSpec(suite),a=perlFinArchives(packages);
	assert.equal(configurations.length,1);assert.equal(typeof resolveComponent,"function");
	const client={component: a.component.sha256,runtime: a.runtime.sha256,installs: []};
	for(const configuration of configurations)for(const mode of perlProofModes)
	{
		const command=commands[configuration],dir=join(records,configuration,mode);
		const row=await runVerifiedPerlInstall({load,command,configuration,mode,handoff,packages,caller: source,resolveComponent,output: dir},s.module,async({root,env,runCopied})=>{
			await writeFile(join(root,"bounds.pl"),bounds,{flag: "wx"});
			const run=async cwd=>{
				const observations=[];for(const [name,pinned] of [["consumer.pl",source],["bounds.pl",bounds]])
{
					assert.deepEqual(await readFile(join(cwd,name)),pinned);
					const r=await runCopied(command,[name],cwd,{...env,PERL5LIB: join(cwd,"installed/lib/perl5")});assert.equal(r.stderr,"");observations.push(r.stdout);
}
				assert.deepEqual(observations,[s.original,s.boundary]);return observations;
			};
			const cold=await run(root),moved=root+"-relocated";await rename(root,moved);await assert.rejects(lstat(root),{code: "ENOENT"});
			const relocated=await run(moved);await assert.rejects(lstat(root),{code: "ENOENT"});
			return {prefix: join(moved,"installed"),observation: {cold,relocated,checks: s.checks,probe: sha256(bounds)}};
		});client.installs.push(row);
	}
	if(suite==="proof")checkPerlProofClient(client,source,bounds,configurations);
	else if(suite==="direct-fin")perlDirectFinObserved("perl",client,configurations);else perlSignatureObserved(suite,inputs,"perl",client,configurations);return client;
}
