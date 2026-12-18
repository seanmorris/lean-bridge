/** @file Accept application or isolated replay-worker stdout only after the complete process exits without diagnostics, signals or timeout. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
/**
 * Preserve caller-selected environment, stdin, deadlines and output budgets without silently discarding successful stderr.
 * Build/package-manager commands with expected diagnostics must retain their separate tool policy.
 *
 * @param command - Actual application, interpreter or isolated consumer worker.
 * @param args - Its original command arguments.
 * @param options - Original process options; stdout and stderr must remain independently captured.
 */
export function runCleanStockApplication(command,args,options={})
{
	assert.ok(options.encoding===undefined||options.encoding==="utf8");const stdio=options.stdio??[options.input===undefined?"ignore":"pipe","pipe","pipe"];assert.ok(Array.isArray(stdio)&&stdio.length===3&&stdio[1]==="pipe"&&stdio[2]==="pipe","application stdout and stderr must both be captured");const child=spawnSync(command,args,{timeout: 180000,maxBuffer: 8<<20,...options,encoding: "utf8",stdio});assert.ifError(child.error);assert.equal(child.signal,null,"stock application terminated by a signal");assert.equal(child.status,0,child.stderr);assert.equal(child.stderr,"","stock application emitted diagnostics, including possible shutdown errors");return child.stdout;
}
