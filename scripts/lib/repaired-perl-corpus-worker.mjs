/** @file Run the installed Perl client in a compatible host environment without forwarding registry credentials. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {isAbsolute} from "node:path";
import {fileURLToPath} from "node:url";
/**
 * Launch the offline worker on the native host or in an explicitly selected compatible environment.
 *
 * @param args - Checkout, extracted original, suite, route, actual interpreter selection and authenticated comparison.
 */
export function runCpanConsumer(...args)
{
	const wrapper=JSON.parse(process.env.LEAN_BRIDGE_PERL_RUNNER_JSON??"[]");assert.ok(Array.isArray(wrapper)&&wrapper.every(s=>typeof s==="string"));if(wrapper.length)assert.ok(isAbsolute(wrapper[0]));
	const worker=fileURLToPath(new URL("../reinstall-perl-corpus-host.mjs",import.meta.url));
	const [cmd,...options]=[...wrapper,process.execPath,worker,...args];const env={PATH: "/usr/bin:/bin",TMPDIR: process.env.TMPDIR??"/tmp"};
	return JSON.parse(execFileSync(cmd,options,{env,timeout: 600000,maxBuffer: 4<<20}));
}
