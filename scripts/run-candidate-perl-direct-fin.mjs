/** @file Exercise both release builds with all four pinned interpreters, prebuilt XS and XS-only fallback. */
import assert from "node:assert/strict";
import {lstat,readFile,rename,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {sha256} from "../src/capsule/node.mjs";
import {runDirectFinHosts} from "./lib/run-direct-fin-hosts.mjs";
import {perlProofConfigs,perlProofModes,runVerifiedPerlInstall} from "./lib/candidate-perl-proof.mjs";
import {perlFinSettings,perlFinHosts,perlFinSources,perlFinTrees,perlFinBoundary,perlFinOutput,perlDirectFinInputs,perlDirectFinObserved,perlFinArchives} from "./lib/candidate-perl-direct-fin.mjs";
import {portableFinOutput} from "./lib/candidate-direct-fin-portable.mjs";

const [checkout,dest,...extra]=process.argv.slice(2);assert.ok(checkout&&dest&&!extra.length);
let commands;
const environment=async(base,load)=>{
	const {checkedRecordPerlExecutables}=await load("tests/helpers/checked-record-perl-install.mjs");assert.ok(process.env.GITHUB_WORKSPACE);
	commands=checkedRecordPerlExecutables(JSON.stringify(Object.fromEntries(perlProofConfigs.map(c=>[c,resolve(process.env.GITHUB_WORKSPACE,".toolchains/perl",c,"bin/perl")]))));
	return {...base,LEAN_BRIDGE_PERLS: JSON.stringify(Object.values(commands)),LEAN_BRIDGE_CORPUS_PERL: commands[perlProofConfigs[0]]};
};
const run=async({profile,load,packages,records,handoff,source,bounds})=>{
	const archives=perlFinArchives(packages),installs=[];
	for(const configuration of perlProofConfigs)for(const mode of perlProofModes)
	{
		console.log("Installed Fin: "+configuration+" "+mode);const command=commands[configuration];
		const row=await runVerifiedPerlInstall({load,configuration,command,mode,handoff,packages,caller: source,output: join(records,configuration,mode)},"LeanBridge::NativeFin",async({root,env,runCopied,copiedCleanEnvironment})=>{
			await writeFile(join(root,"bounds.pl"),bounds,{flag: "wx"});
			const execute=async(d,e)=>{
				assert.deepEqual(await readFile(join(d,"consumer.pl")),source);assert.deepEqual(await readFile(join(d,"bounds.pl")),bounds);
				const outputs=[];for(const f of ["consumer.pl","bounds.pl"]){const r=await runCopied(command,[f],d,e);assert.equal(r.stderr,"");outputs.push(r.stdout);}
				assert.deepEqual(outputs,[perlFinOutput,portableFinOutput]);return outputs;
			};
			const cold=await execute(root,env),moved=root+"-relocated",prefix=join(moved,"installed");
			await rename(root,moved);await assert.rejects(lstat(root),{code: "ENOENT"});
			const relocated=await execute(moved,{...copiedCleanEnvironment,PERL5LIB: join(prefix,"lib/perl5")});
			await assert.rejects(lstat(root),{code: "ENOENT"});return {prefix,observation: {cold,relocated,checks: 2024,probe: perlFinBoundary}};
		});installs.push(row);
	}
	const client={component: archives.component.sha256,runtime: archives.runtime.sha256,installs};perlDirectFinObserved(profile,client);return client;
};
const tools=async()=>({executables: Object.fromEntries(await Promise.all(Object.entries(commands).map(async([c,path])=>[c,sha256(await readFile(path))])))});
await runDirectFinHosts(checkout,dest,{name: "Perl",hosts: perlFinHosts,settings: perlFinSettings,trees: perlFinTrees,sources: perlFinSources,inputs: perlDirectFinInputs,archives: perlFinArchives,environment,tools,run,observed: perlDirectFinObserved});
