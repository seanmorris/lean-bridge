/** @file Successful stock applications must exit cleanly without hidden shutdown diagnostics on stderr. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
/**
 * Reject nonzero exits, signals, timeouts and successful exits with diagnostics such as Python's ignored atexit errors.
 *
 * @param command - Absolute stock interpreter executable.
 * @param args - Public caller and verifier arguments.
 * @param cwd - Installed application directory.
 * @param env - Explicit tool-free consumer environment.
 */
export function runCheckedStockChild(command,args,cwd,env)
{
	const p=spawnSync(command,args,{cwd,env,encoding: "utf8",timeout: 180000,maxBuffer: 8<<20,stdio: ["ignore","pipe","pipe"]});assert.ifError(p.error);assert.equal(p.signal,null);assert.equal(p.status,0,p.stderr);assert.equal(p.stderr,"","stock application emitted stderr, possibly during shutdown");return p.stdout;
}
