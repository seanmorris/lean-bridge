/** @file Run the candidate's full program and the independent field caller in each cold and relocated install. */
import assert from "node:assert/strict";
import {lstat,readFile,realpath,rename,writeFile} from "node:fs/promises";
import {join,relative} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {perlProofConfigs,perlProofModes,runVerifiedPerlInstall} from "./candidate-perl-proof.mjs";
import {perlFinArchives} from "./candidate-perl-direct-fin.mjs";
import {perlPacketObservation,perlPacketSpec} from "./candidate-perl-packet-fields.mjs";

/**
 * Check a Packet application across the required Perl configurations.
 *
 * @param suite - Selected application or signature suite.
 * @param client - Downstream application under test.
 * @param inputs - Pinned source files and tool inputs.
 * @param configurations - Perl interpreter configurations under test.
 */
export function perlPacketClient(suite,client,inputs,configurations=perlProofConfigs)
{
	const caller=sha256(inputs.client.perl),probe=sha256(inputs.bounds.perl);
	assert.deepEqual(client.installs.map(x=>[x.configuration,x.mode]),configurations.flatMap(c=>perlProofModes.map(m=>[c,m])));
	assert.notEqual(client.component,client.runtime);
	const observations=client.installs.map(row=>{
		assert.deepEqual([row.caller,row.probe],[caller,probe]);assert.deepEqual(row.cold,row.relocated);
		for(const role of ["component","runtime"])
{
			assert.match(client[role],/^[0-9a-f]{64}$/u);
			assert.deepEqual([row.traces[role].archive,row.traces[role].operation],[client[role],row.mode==="build-xs"?"generated-xs-only":"prebuilt-xs"]);
}
		const {result,output}=row.cold;return {configuration: row.configuration,mode: row.mode,observed: perlPacketObservation(suite,row.configuration,row.mode,result,output)};
	});
	return {component: client.component,runtime: client.runtime,observations};
}
/**
 * Run the selected Packet program with the recorded tools.
 *
 * @param options - Client execution and installation settings.
 * @param suite - Selected application or signature suite.
 * @param commands - Command set for the selected interpreter trials.
 * @param inputs - Pinned source files and tool inputs.
 */
export async function runPerlPacketClient(options,suite,commands,inputs)
{
	const {profile,load,packages,records,handoff,source,bounds,resolveComponent,configurations=perlProofConfigs}=options;assert.equal(profile,"perl");
	assert.ok(configurations.length&&configurations.every(c=>perlProofConfigs.includes(c))&&new Set(configurations).size===configurations.length);
	const s=perlPacketSpec(suite),a=perlFinArchives(packages),installs=[];
	for(const configuration of configurations)for(const mode of perlProofModes)
	{
		const command=commands[configuration];(options.log??console.log)(suite+": "+configuration+" "+mode);
		const row=await runVerifiedPerlInstall({load,command,configuration,mode,handoff,packages,caller: source,resolveComponent,output: join(records,configuration,mode)},"LeanBridge::"+s.module,
			async({root,env,runCopied})=>{
				await writeFile(join(root,"boundary.pl"),bounds,{flag: "wx"});
				const invoke=async dir=>{
					const lib=join(dir,"installed/lib/perl5"),safe={...env,PERL5LIB: lib};
					const actual=await runCopied(command,["consumer.pl"],dir,safe);assert.equal(actual.stderr,"");
					const result=JSON.parse(actual.stdout);assert.equal(await realpath(result.api),result.api);
					assert.ok(result.api.startsWith(lib+"/"));result.api=relative(lib,result.api);
					const b=await runCopied(command,["boundary.pl"],dir,safe);assert.equal(b.stderr,"");
					perlPacketObservation(suite,configuration,mode,result,b.stdout);
					for(const [p,h] of Object.entries(result.native_libraries))
{
						const f=join(lib,p);assert.equal(await realpath(f),f);assert.equal(sha256(await readFile(f)),h);
}
					return {result,output: b.stdout};
				};
				const cold=await invoke(root),moved=root+"-relocated";await rename(root,moved);await assert.rejects(lstat(root),{code: "ENOENT"});
				assert.deepEqual(await readFile(join(moved,"boundary.pl")),bounds);assert.deepEqual(await readFile(join(moved,"consumer.pl")),source);
				const relocated=await invoke(moved);assert.deepEqual(cold,relocated);return {prefix: join(moved,"installed"),observation: {cold,relocated,probe: sha256(bounds)}};
			}
		);
		installs.push(row);
	}
	const client={component: a.component.sha256,runtime: a.runtime.sha256,installs};
	perlPacketClient(suite,client,inputs,configurations);return client;
}
