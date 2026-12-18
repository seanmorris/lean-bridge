/** @file Authenticate installed checked callbacks on the immutable npm candidate. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sha256 } from "../../src/capsule/node.mjs";
import { hashBindingIr } from "../../src/binding-ir/canonical.mjs";
import { corpusCandidate,successorNpmProduct } from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import { runStrictNpmCaller } from "./candidate-ts-records.mjs";

export const npmCheckedSuites={
	"callback-subtype": {pkg: "callbacksubtypes",test: "tests/callback-subtype-npm-browser.test.mjs",caller: "callback-subtype-consumers",checks: 18,rejections: 7,callbackCalls: 3}
	, "callback-checked-record": {pkg: "callbackcheckedrecords",test: "tests/callback-checked-record-npm-browser.test.mjs",caller: "callback-checked-record-consumers",checks: 26,rejections: 12,callbackCalls: 5}
};
const json=async path=>JSON.parse(await readFile(path));
const basic=b=>[b.bindingIrSha256,b.receiptSha256,b.componentArchiveSha256,b.runtimeArchiveSha256];

/**
 * Bind the exact IR in the tarball to the original build and to the fresh downstream installation.
 *
 * @param build - Original route's build record.
 * @param ir - Packaged binding metadata bytes.
 * @param receipt - Shipped npm handoff.
 * @param call - Independent strict TypeScript execution against that handoff.
 */
export function checkNpmCheckedPackage(build,ir,receipt,call)
{
	assert.deepEqual(basic(build),[hashBindingIr(JSON.parse(ir)),call.receiptSha256,call.component,call.runtime]);
	assert.deepEqual([receipt.bindingIrSha256,receipt.package.sha256,receipt.runtime.sha256],[build.bindingIrSha256,call.component,call.runtime]);
}

/**
 * Do not equate an independent build of the ordinary package with one of the reviewed package.
 *
 * @param sets - Clean passes with route-specific archive identities and emitted callers.
 * @param suite - Exact original test selection.
 */
export function checkNpmCheckedRepeats(sets,suite)
{
	assert.ok(Object.hasOwn(npmCheckedSuites,suite));assert.equal(sets.length,2);
	const [rows]=sets,paths=["ordinary","reviewed"];
	for(const r of sets) assert.deepEqual(r.map(x=>x.route),paths);
	assert.deepEqual(sets[1],rows);
	assert.equal(new Set(rows.map(r=>r.component)).size,paths.length);assert.equal(new Set(rows.map(r=>r.runtime)).size,1);
}

/**
 * Run the candidate's own original verifier over each pass, then reinstall the exact package
 * for a strict, emitted TypeScript run. Preserve original TAP and reports separately from
 * reproducible package identities: browser diagnostics can differ across fresh processes.
 *
 * @param cwd - Clean checkout containing the candidate checkers.
 * @param folder - Original output root with one directory per pass.
 * @param suite - One of the allowlisted callback fixtures.
 * @param candidate - Historical product by default; successor replay must name its fixed product.
 */
export async function inspectNpmChecked(cwd,folder,suite,candidate=corpusCandidate)
{
	assert.ok([corpusCandidate,successorNpmProduct,workshopPackageProduct].includes(candidate));
	assert.ok(Object.hasOwn(npmCheckedSuites,suite));const cfg=npmCheckedSuites[suite];
	const tool="scripts/check-"+suite+"-browser-ci.mjs",runner="scripts/run-"+suite+"-browser-ci.sh",original=p=>execFileSync("git",["show",candidate+":"+p],{cwd});
	const files=[tool,runner,cfg.test,...["javascript.mjs","types.mts"].map(n=>"tests/fixtures/"+cfg.caller+"/"+n)];
	const inputs={};for(const file of files)
	{const b=original(file);assert.deepEqual(await readFile(join(cwd,file)),b,file);inputs[file]=sha256(b);}
	const run=(...args)=>execFileSync(process.execPath,[tool,...args],{cwd,maxBuffer: 8<<20});
	const originals={},sets=[];let nodeVersion;
	for(const pass of ["first","second"])
	{
		const base=join(folder,pass),records=join(base,"records"),tap=join(base,"acceptance.tap"),rows=[],checks={};
		originals[pass]={tap: sha256(await readFile(tap)),checks};
		const rt=join(base,"runtime-before.json"),raw=await readFile(rt);assert.deepEqual(await readFile(join(base,"runtime-after.json")),raw);
		const n=JSON.parse(raw).node;assert.match(n,/^v22\.\d+\.\d+$/u);if(nodeVersion) assert.equal(nodeVersion,n);else nodeVersion=n;
		const b=run("--producer",candidate,"--tap",tap,"--runtime",rt,"--records",records);
		assert.deepEqual(await readFile(join(base,"verification.json")),b);
		checks.verified=sha256(b);const report=await json(join(records,"report.json"));assert.equal(report.producerCommit,candidate);
		checks.report=sha256(await readFile(join(records,"report.json")));assert.deepEqual(report.expected,{checks: cfg.checks,rejections: cfg.rejections,callbackCalls: cfg.callbackCalls});
		assert.deepEqual(basic(report.builds[0]),basic(report.builds[1]));
		for(const [i,route] of ["ordinary","reviewed"].entries())
		{
			const d=join(records,route),handoff=join(d,"handoff"),receipt=await json(join(handoff,"component-package-receipt.json"));
			const build=report.builds[i===0 ? 0 : 2];assert.equal(build.route,route);assert.deepEqual(receipt,report.routes[route].receipt);
			const typed=await runStrictNpmCaller(handoff,cfg.pkg);
			const {node,...call}=typed;assert.match(node,/^v22\.\d+\.\d+$/u);
			const arc=join(handoff,receipt.package.archive),ir=execFileSync("tar",["-xOzf",arc,"package/metadata/binding-ir.json"],{maxBuffer: 16<<20});
			checkNpmCheckedPackage(build,ir,receipt,call);
			rows.push({route,component: call.component,runtime: call.runtime,ir: sha256(ir),binding: build.bindingIrSha256,receipt: call.receiptSha256,typed: call});
		}
		sets.push(rows);
	}
	checkNpmCheckedRepeats(sets,suite);return {inputs,originals,rows: sets[0]};
}
