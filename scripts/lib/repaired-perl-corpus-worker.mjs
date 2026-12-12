/** @file Run the installed Perl client in a compatible host environment without forwarding registry credentials. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {isAbsolute} from "node:path";
import {fileURLToPath} from "node:url";
import {runTariffContainer} from "./repaired-perl-tariff-container.mjs";
/**
 * Launch the offline worker on the native host or in an explicitly selected compatible environment.
 *
 * @param args - Checkout, extracted original, suite, route, actual interpreter selection and authenticated comparison.
 */
export function runCpanConsumer(...args)
{
	return cpanWorker("corpus",args);
}
/** Launch the standalone Tariff programs in the same bounded host environment as the other CPAN clients. */
export function runTariffConsumer(...args)
{
	if(process.env.LEAN_BRIDGE_TARIFF_REPLAY_IMAGE)return runTariffContainer(args,process.env.LEAN_BRIDGE_TARIFF_REPLAY_IMAGE);
	return cpanWorker("tariff",args);
}
function cpanWorker(name,args)
{
	const wrapper=JSON.parse(process.env.LEAN_BRIDGE_PERL_RUNNER_JSON??"[]");assert.ok(Array.isArray(wrapper)&&wrapper.every(s=>typeof s==="string"));if(wrapper.length)assert.ok(isAbsolute(wrapper[0]));
	const worker=fileURLToPath(new URL("../reinstall-perl-"+name+"-host.mjs",import.meta.url));
	const [cmd,...options]=[...wrapper,process.execPath,worker,...args];const env={PATH: "/usr/bin:/bin",TMPDIR: process.env.TMPDIR??"/tmp"};
	return JSON.parse(execFileSync(cmd,options,{env,timeout: 600000,maxBuffer: 4<<20}));
}
