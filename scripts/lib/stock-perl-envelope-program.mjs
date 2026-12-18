/** @file Exercise the unchanged full recursive Envelope callers through exact installed CPAN modules on one real Perl ABI. */
import assert from "node:assert/strict";
import {lstat,readFile,rename,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlEnvelopeObservation} from "./candidate-perl-envelope.mjs";
import {perlProofModes,runVerifiedPerlInstall} from "./candidate-perl-proof.mjs";
import {checkStockPerlCheckedObservation} from "./stock-perl-checked-program.mjs";
const hash=v=>sha256(canonicalJson(v)),module="LeanBridge::Recursive";
/**
 * Retain both full public outputs, both runtime/component traces, actual provider identities and the absent original install path.
 *
 * @param options - Immutable SDK installer, selected real Perl, exact handoff, callers and component-only resolver.
 */
export async function runStockPerlEnvelope(options)
{
	const {route,configuration,command,records,load,packages,handoff,source,setup,bounds,observer,resolveComponent}=options,client={route,component: packages.find(p=>p.role==="component").artifacts[0].sha256,runtime: packages.find(p=>p.role==="runtime").artifacts[0].sha256,installs: []};for(const mode of perlProofModes)
	{
		const dir=join(records,configuration,mode),row=await runVerifiedPerlInstall({load,command,configuration,mode,handoff,packages,caller: source,resolveComponent,output: dir},module,async({root,env,runCopied,interpreter})=>{
			await writeFile(join(root,"fixture.pl"),setup,{flag: "wx"});await writeFile(join(root,"boundary.pl"),bounds,{flag: "wx"});await writeFile(join(root,"ObserveProviders.pm"),observer,{flag: "wx"});const files=JSON.parse(await readFile(join(dir,"installed-files.json"))),run=async cwd=>{
				const values=[];assert.deepEqual(await readFile(join(cwd,"fixture.pl")),setup);assert.deepEqual(await readFile(join(cwd,"ObserveProviders.pm")),observer);for(const [name,pinned] of [["consumer.pl",source],["boundary.pl",bounds]])
				{
					assert.deepEqual(await readFile(join(cwd,name)),pinned);const prefix=join(cwd,"installed"),output=name+".loaded.json",r=await runCopied(command,["-I"+cwd,"-MObserveProviders="+[module,prefix,output].join(","),name],cwd,{...env,PERL5LIB: join(prefix,"lib/perl5")});assert.equal(r.stderr,"");const observed=JSON.parse(await readFile(join(cwd,output)));const outcome=JSON.parse(r.stdout);assert.equal(r.stdout,JSON.stringify(JSON.parse(canonicalJson(outcome)))+"\n");const loaded=checkStockPerlCheckedObservation(observed,{prefix,files,command,interpreter,module});if(name==="boundary.pl")for(const [role,name]of [["api","LeanBridge/Recursive.pm"],["runtime","LeanBridge/Runtime.pm"]])
					{assert.equal(outcome[role],join(prefix,loaded.modules[name].path));outcome[role]=loaded.modules[name].path.slice("lib/perl5/".length);}values.push({outcome,loaded});
				}checkStockPerlEnvelopeOutcomes(values,configuration);return values;
			};
			const cold=await run(root),moved=root+"-relocated";await rename(root,moved);await assert.rejects(lstat(root),{code: "ENOENT"});const relocated=await run(moved);await assert.rejects(lstat(root),{code: "ENOENT"});assert.deepEqual(cold,relocated);const checks=checkStockPerlEnvelopeOutcomes(cold,configuration);return {prefix: join(moved,"installed"),observation: {cold,relocated,checks,setup: sha256(setup),probe: sha256(bounds),observer: sha256(observer),providers: hash(cold.map(v=>v.loaded))}};
		});client.installs.push(row);
	}return client;
}

/**
 * Validate both unchanged public program outcomes, including boundary paths already checked against actual loaded providers.
 *
 * @param values - Original and boundary program outcomes.
 * @param configuration - Actual Perl version/threading configuration.
 */
export function checkStockPerlEnvelopeOutcomes(values,configuration)
{
	assert.equal(values.length,2);perlEnvelopeObservation(configuration,values[0].outcome,values[1].outcome);return values[0].outcome.checks;
}
