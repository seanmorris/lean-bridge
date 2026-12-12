/** @file Start already-built consumer binaries without publisher tools or ambient loader variables. */
import assert from "node:assert/strict";
import {isAbsolute} from "node:path";
import {copiedCleanEnvironment,runCopied} from "../../tests/helpers/copied-fixture-install.mjs";
/**
 * Use the compatible guest if configured; neither the Cargo registry nor the source tree is needed.
 *
 * @param exe - Absolute path to the deployed executable.
 * @param where - Original or relocated deployment directory.
 */
export function runNativeConsumerBinary(exe,where)
{
	const wrap=JSON.parse(process.env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON??"[]");
	assert.ok(Array.isArray(wrap)&&wrap.every(v=>typeof v==="string")&&(!wrap.length||isAbsolute(wrap[0])));
	assert.ok(isAbsolute(exe)&&isAbsolute(where));
	const [bin,...args]=[...wrap,"/usr/bin/env","-i","-C",where,"PATH=/no-publisher-tools","LEAN_NUM_THREADS=1","TMPDIR="+where,exe];
	return runCopied(bin,args,where,copiedCleanEnvironment);
}
