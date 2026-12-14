/** @file Permit only CPython 3.12's exact deprecation notice from the frozen original fork/PID-guard test, never shutdown errors. */
import assert from "node:assert/strict";
import {runCheckedStockProcess} from "./stock-checked-child.mjs";
/**
 * The original 24e2400c caller deliberately forks at line 79 after Lean has initialized native threads.
 * Its child must refuse IO before entering Lean; CPython 3.12 can warn about the fork itself.
 *
 * @param stderr - Complete actual child stderr, including shutdown output.
 * @param context - Actual selected ABI, frozen caller, program path and spawned process ID.
 */
export function checkJournalPublicStderr(stderr,context)
{
	const {abi,id,program,pid}=context;assert.ok(["311","312"].includes(abi)&&["original","boundary"].includes(id));assert.ok(Number.isSafeInteger(pid)&&pid>0);assert.ok(program.endsWith("/"+id+".py"));if(stderr==="")return;assert.deepEqual([abi,id],["312","original"],"unexpected Journal application stderr");assert.equal(stderr,program+":79: DeprecationWarning: This process (pid="+pid+") is multi-threaded, use of fork() may lead to deadlocks in the child.\n  child = os.fork()\n","unexpected Journal application stderr, possibly during shutdown");
}
/**
 * Check the real process and its complete diagnostic stream; no warning filters or stderr suppression enter Python.
 *
 * @param command - Pinned stock CPython executable.
 * @param args - Observer, unchanged program and installed-package arguments.
 * @param cwd - Actual installed application directory.
 * @param env - Explicit tool-free environment.
 * @param context - Selected ABI and original/boundary caller ID.
 */
export function runCheckedJournalChild(command,args,cwd,env,context)
{
	assert.deepEqual(args.slice(0,2),["-S","-B"]);const p=runCheckedStockProcess(command,args,cwd,env);checkJournalPublicStderr(p.stderr,{...context,program: args[3],pid: p.pid});return p.stdout;
}
