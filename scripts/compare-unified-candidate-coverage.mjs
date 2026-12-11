/** @file Count exact successor evidence against, but never change, the frozen release verdict. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";

const [folder,output,...extra]=process.argv.slice(2);assert.ok(output&&!extra.length,"Expected authenticated evidence directory and new output file");
const product="c601940973e36c37c08b118f29538180f435b2ae",baseline="226b7fe8db2bfef130b0587bcfabd9b218e1f759";
const cwd=fileURLToPath(new URL("..",import.meta.url)),result=spawnSync(process.execPath,["scripts/candidate-release-gaps.mjs","--check"],{cwd,encoding: "utf8",maxBuffer: 16<<20});
assert.ifError(result.error);assert.equal(result.status,2,result.stderr);const gate=JSON.parse(result.stdout);
assert.deepEqual([gate.candidate,gate.status],[baseline,"blocked"]);
const baselineIds={deployment: new Set([...gate.cells.missingDefaultRelocationWitness,...gate.cells.unreviewedSystemWitness]),installed: new Set(gate.cells.missingInstalledReceipt)};
const refused=new Set(gate.cells.compilerRefusal),covered={deployment: new Set(),installed: new Set()},sources={};
assert.equal(new Set([...baselineIds.deployment,...baselineIds.installed,...refused]).size,gate.unresolved);
const slices=[
	["native-oracle-coverage.json",48869299929,"deployment",r=>r.attributed]
	, ["component-oracle/coverage.json",48873820878,"deployment",r=>r.attributed]
	, ["native-values/coverage.json",48874426941,"deployment",r=>r.attributed]
	, ["systems-host-null.json",48877917885,"installed",r=>r.formerlyMissingInstalled]
	, ["systems-iterators.json",48879036841,"installed",r=>r.positions]
];
for(const [file,run,category,positions] of slices)
{
	const bytes=await readFile(join(folder,file)),r=JSON.parse(bytes),ids=positions(r);
	assert.equal(r.product??r.successor??r.candidate,product);if(r.baseline!==undefined)assert.equal(r.baseline,baseline);
	assert.equal(r.run??r.hosted?.run??r.provenance?.run,run);
	assert.ok(ids.length>0);assert.equal(new Set(ids).size,ids.length);const before=covered[category].size;
	for(const id of ids)
	{
		assert.ok(baselineIds[category].has(id)&&!refused.has(id),"Unexpected "+category+" position "+id);
		covered[category].add(id);
	}
	sources[file]={run,category,sha256: sha256(bytes),positions: ids.length,additional: covered[category].size-before};
}
const counts=Object.fromEntries(Object.entries(baselineIds).map(([k,set])=>[k,{baseline: set.size,verifiedOnSuccessor: covered[k].size,withoutSuccessorMatch: set.size-covered[k].size}]));
const matched=new Set([...covered.deployment,...covered.installed]).size;
await writeFile(resolve(output),canonicalJson({scope: "successor-evidence-versus-frozen-open-positions-not-a-release-verdict",product,baseline,baselineStatus: gate.status,sources,counts,distinctPreviouslyOpen: matched,compilerRefusalsNotCredited: refused.size}),{flag: "wx"});
console.log(matched+" distinct previously open positions: "+covered.deployment.size+" deployment and "+covered.installed.size+" installed; no compiler refusal credited");
