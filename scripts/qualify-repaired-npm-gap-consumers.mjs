/** @file Run five installed consumer environments from the exact repaired Pulls or Gauge handoffs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {inspectGapArchive} from "./lib/candidate-npm-gap-archives.mjs";
import {executeNpmGapConsumers} from "./lib/candidate-npm-gap-execute.mjs";
import {checkGapRow} from "./lib/candidate-npm-gap-clients.mjs";
import {compareNamedGap,syncGapParents} from "./lib/repaired-npm-gap-deliveries.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [checkout,module,root,dest,...extra]=process.argv.slice(2);assert.ok(checkout&&Object.hasOwn(syncGapParents,module)&&root&&dest&&!extra.length);
const cwd=await realpath(checkout),release=await realpath(root),verifier=process.env.GITHUB_SHA;
assert.match(verifier,/^[a-f0-9]{40}$/u);assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim(),workshopPackageProduct);
const raw=await readFile(join(release,"builds.json")),b=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(b));
assert.deepEqual([b.candidate,b.verifier,b.scope],[workshopPackageProduct,verifier,"twice-built-npm-"+module]);
const builds=[];
for(const project of module==="Gauge"?["Inspector","Gauge"]:[module])for(const route of project==="Inspector"?["ordinary"]:["ordinary","reviewed"])
{
	const src=join(release,project,route),first=await inspectGapArchive(join(src,"first"),project,route);
	assert.deepEqual(await inspectGapArchive(join(src,"second"),project,route),first);builds.push(first);
}
assert.deepEqual(builds,b.rows);const original={builds},peer=builds.find(v=>v.module==="Inspector"),groups={};
const previous=await readFile(new URL("../docs/evidence/candidate-226b7fe8/npm-"+module.toLowerCase()+".json",import.meta.url));
for(const group of ["node","browser"])
{
	const nodeOnly=group==="node",rows=[];
	for(const facts of builds.filter(v=>v.module===module))
	{
		const work=await mkdtemp(join(tmpdir(),"lb-repaired-named-gap-"));
		try
		{
			const ctx={cwd,work,module,facts,peer,nodeOnly,named: true,set: join(release,module,facts.route,"first"),peerSet: peer?join(release,"Inspector/ordinary/first"):null};
			const installed=await executeNpmGapConsumers(ctx),row={route: facts.route,receipt: facts.receipt,...installed};
			checkGapRow(module,row,facts,peer,nodeOnly);rows.push(row);console.log(module+"/"+group+"/"+facts.route+" named consumers "+sha256(canonicalJson(row)));
		}finally
		{await rm(work,{recursive: true});}
	}
	compareNamedGap(module,{original,rows},previous,false,!nodeOnly);groups[group]=rows;
}
const output=canonicalJson({scope: "repaired-named-sync-clients",module,product: b.candidate,verifier,builds: sha256(raw),groups});
await writeFile(dest,output,{flag: "wx"});console.log(module+" named consumers "+sha256(output));
