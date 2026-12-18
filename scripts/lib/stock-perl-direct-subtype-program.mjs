/** @file Exercise the unchanged full direct-Subtype callers through exact installed CPAN modules on one real Perl ABI. */
import assert from "node:assert/strict";
import {lstat,readFile,rename,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkSubtypePair} from "./candidate-direct-subtype.mjs";
import {perlProofModes,runVerifiedPerlInstall} from "./candidate-perl-proof.mjs";
import {checkStockPerlCheckedObservation} from "./stock-perl-checked-program.mjs";
const hash=v=>sha256(canonicalJson(v)),module="LeanBridge::StructuralSubtypes";
/**
 * Retain both full public outputs, both runtime/component traces, actual provider identities and the absent original install path.
 *
 * @param options - Immutable SDK installer, selected real Perl, exact handoff, callers and component-only resolver.
 */
export async function runStockPerlDirectSubtype(options)
{
	const {route,configuration,command,records,load,packages,handoff,source,bounds,observer,resolveComponent}=options,client={route,component: packages.find(p=>p.role==="component").artifacts[0].sha256,runtime: packages.find(p=>p.role==="runtime").artifacts[0].sha256,installs: []};for(const mode of perlProofModes)
	{
		const dir=join(records,configuration,mode),row=await runVerifiedPerlInstall({load,command,configuration,mode,handoff,packages,caller: source,resolveComponent,output: dir},module,async({root,env,runCopied,interpreter})=>{
			await writeFile(join(root,"boundary.pl"),bounds,{flag: "wx"});await writeFile(join(root,"ObserveProviders.pm"),observer,{flag: "wx"});const files=JSON.parse(await readFile(join(dir,"installed-files.json"))),run=async cwd=>{
				const values=[];assert.deepEqual(await readFile(join(cwd,"ObserveProviders.pm")),observer);for(const [name,pinned] of [["consumer.pl",source],["boundary.pl",bounds]])
				{
					assert.deepEqual(await readFile(join(cwd,name)),pinned);const prefix=join(cwd,"installed"),output=name+".loaded.json",r=await runCopied(command,["-I"+cwd,"-MObserveProviders="+[module,prefix,output].join(","),name],cwd,{...env,PERL5LIB: join(prefix,"lib/perl5")});assert.equal(r.stderr,"");const observed=JSON.parse(await readFile(join(cwd,output)));values.push({stdout: r.stdout,loaded: checkStockPerlCheckedObservation(observed,{prefix,files,command,interpreter,module})});
				}checkSubtypePair(values.map(v=>[v.stdout,v.stdout]));return values;
			};
			const cold=await run(root),moved=root+"-relocated";await rename(root,moved);await assert.rejects(lstat(root),{code: "ENOENT"});const relocated=await run(moved);await assert.rejects(lstat(root),{code: "ENOENT"});assert.deepEqual(cold,relocated);const checks=checkSubtypePair(cold.map((v,i)=>[v.stdout,relocated[i].stdout]));return {prefix: join(moved,"installed"),observation: {cold,relocated,checks,probe: sha256(bounds),observer: sha256(observer),providers: hash(cold.map(v=>v.loaded))}};
		});client.installs.push(row);
	}return client;
}
