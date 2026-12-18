/** @file Re-execute the immutable candidate's original installed-package checker. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,readFile,symlink } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname,join } from "node:path";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";
import { checkProofRouteTap } from "./candidate-proof-jobs.mjs";

/**
 * Export the checker and its dependencies from the immutable candidate tree.
 *
 * @param cwd - Pinned checkout used by the original checker's Git commands.
 * @param root - Private extraction directory; the caller owns cleanup.
 */
export async function openProofChecker(cwd,root)
{
	// Export code from the pinned tree. A sparse release checkout may omit even
	// an indirectly imported browser helper. Never borrow a checker from HEAD.
	const code=await mkdtemp(join(root,"checker-"));
	execFileSync("bash",["-c",'set -euo pipefail; git archive "$1" scripts src schema config tests/helpers tests/fixtures site package.json package-lock.json | tar -xf - -C "$2"',"candidate-checker",corpusCandidate,code],{cwd});
	const req=createRequire(join(cwd,"package.json")), ts=req.resolve("typescript/package.json");
	const lock=JSON.parse(await readFile(join(code,"package-lock.json")));
	assert.equal(JSON.parse(await readFile(ts)).version,lock.packages["node_modules/typescript"].version);
	await symlink(dirname(dirname(ts)),join(code,"node_modules"),"dir");
	return code;
}

/**
 * Compare the rerun against the original terminal TAP, report and package receipt.
 *
 * @param cwd - Pinned candidate checkout.
 * @param root - Extracted route records.
 * @param code - Checker exported from the pinned Git tree.
 * @param lane - Original workflow lane.
 * @param route - Ordinary or reviewed.
 */
export async function verifyProofRoute(cwd,root,code,lane,route)
{
	const git=(...args)=>execFileSync("git",args,{cwd});
	const dir=join(root,route), records=join(dir,"records"), checker="scripts/check-direct-proof-erasure-"+lane.checker+"-ci.mjs";
	const tap=await readFile(join(dir,"run.tap")); checkProofRouteTap(tap,lane,route);
	const entry=join(code,checker); assert.deepEqual(await readFile(entry),git("show",corpusCandidate+":"+checker));
	const args=[entry,...lane.group ? ["--group",lane.group] : [],...lane.profile ? ["--profile",lane.profile] : [],"--route",route,"--producer",corpusCandidate,"--directory",records,"--tap",join(dir,"run.tap")];
	const actual=execFileSync(process.execPath,args,{cwd,timeout: 300000,maxBuffer: 16<<20});
	assert.deepEqual(actual,await readFile(join(dir,"verified.json")));
	const verified=JSON.parse(actual); assert.equal(verified.producerCommit,corpusCandidate); assert.equal(verified.route,route);
	const raw=await readFile(join(records,"report.json")), report=JSON.parse(raw);
	assert.equal(report.producerCommit,corpusCandidate); assert.equal(report.route,route); assert.equal(report.builds.length,2);
	assert.deepEqual(report.builds[0],report.builds[1]); assert.equal(report.independentBuilds,2);
	for(const flag of ["relocatedInstallation","offlineInstall","compilerFreePath","sourceRemovedBeforeInstallation","reproducible"]) assert.equal(report[flag],true);
	const meta=await readFile(join(records,"handoff",lane.checker==="npm" ? "component-package-receipt.json" : "package-set-receipt.json"));
	assert.deepEqual(JSON.parse(meta),report.receipt);
	return {records,checker,tap,verified,raw,report,meta};
}
