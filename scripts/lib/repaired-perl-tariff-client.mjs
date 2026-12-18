/** @file Run all four original Tariff applications before and after relocating a stock CPAN install. */
import assert from "node:assert/strict";
import {lstat,mkdir,rename,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {checkTariffRuntime,perlTariffModule} from "./candidate-perl-tariff.mjs";
import {runVerifiedPerlInstall} from "./candidate-perl-proof.mjs";
import {resolveCpanComponent} from "./successor-cpan-resolver.mjs";
/**
 * Request only TariffQuotes. The cpanm client must install its exact runtime as a dependency in the new prefix.
 *
 * @param input - Verified handoff, clean staging directory, actual interpreter and forced XS mode.
 * @param clients - Five original application sources from the pinned product.
 */
export async function installTariffClient(input,clients)
{
	const {command}=input;
	return runVerifiedPerlInstall({...input,caller: clients["tariff-fields.pl"],resolveComponent: resolveCpanComponent},perlTariffModule,async({root,env,runCopied,copiedCleanEnvironment,interpreter})=>{
		await writeFile(join(root,"host.pl"),clients["tariff-host-fields.pl"],{flag: "wx"});
		for(const [name,file] of [["incoming","tariff-incoming.pl"],["application","tariff-application.pl"]])
{
			await mkdir(join(root,name));await writeFile(join(root,name,"tariff-incoming.pl"),clients[file],{flag: "wx"});
			await writeFile(join(root,name,"observer.pl"),clients["tariff-incoming-observer.pl"],{flag: "wx"});
}
		const execute=async(dir,environment)=>{
			const call=async p=>{
				const v=await runCopied(command,[p],dir,{...environment,TARIFF_INSTALL: dir,LD_BIND_NOW: "1",LEAN_NUM_THREADS: "1"});
				assert.equal(v.stderr,"");return JSON.parse(v.stdout);
			};
			const result={fields: await call("consumer.pl"),host: await call("host.pl"),incoming: await call("incoming/observer.pl"),application: await call("application/observer.pl")};
			checkTariffRuntime(result,interpreter.identity);return result;
		};
		const cold=await execute(root,env),moved=root+" relocated";await rename(root,moved);
		await assert.rejects(lstat(root),{code: "ENOENT"});
		const prefix=join(moved,"installed"),relocated=await execute(moved,{...copiedCleanEnvironment,PERL5LIB: join(prefix,"lib/perl5")});
		assert.deepEqual(relocated,cold);return {prefix,observation: {cold,relocated}};
	});
}
