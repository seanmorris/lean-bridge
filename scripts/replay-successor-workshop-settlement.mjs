/** @file Authenticate the original downstream job and its parent, then independently install the component in each released build. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,readdir,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {readFiveOriginal} from "./lib/candidate-five-origin.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {inspectWorkshopHandoff} from "./lib/candidate-workshop-handoff.mjs";
import {workshopOriginal} from "./lib/successor-workshop-origin.mjs";
import {workshopInstalledPositions} from "./lib/successor-workshop-object-positions.mjs";
import {checkSettlementSources,runWorkshopSettlement,workshopTaskInterface} from "./lib/successor-workshop-settlement.mjs";
import {workshopSettlementPositions} from "./lib/successor-workshop-settlement-positions.mjs";

const [verifier,runId,jobId,checkout,parentPath,out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length);
assert.match(verifier,/^[a-f0-9]{40}$/u);assert.ok([runId,jobId].every(s=>/^[1-9]\d*$/u.test(s)&&Number.isSafeInteger(Number(s))));
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();await checkSettlementSources();
const raw=await readFile(resolve(parentPath)),parent=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(parent));assert.equal(workshopInstalledPositions(parent).length,40);
assert.deepEqual(raw,execFileSync("git",["show",verifier+":docs/evidence/package-repair-f3376a0/npm-workshop-objects-hosted.json"],{cwd: new URL("../",import.meta.url),maxBuffer: 2<<20}));
const run=Number(runId),job=Number(jobId),suite="workshop-delivery";
const lane={run,job,verifier,workflow: "candidate-workshop-delivery.yml",tag: "unified-workshop-settlement",artifactProduct: workshopPackageProduct,only: suite,title: "Settle tasks through named Workshop installations in five hosts",setup: ["Check out the downstream verifier and callers","Check out the pinned consumer installation helpers","Install the pinned clients and browser engines"],execution: "Verify the original archives and execute the relocated clients",uploadStep: "Retain the client observations and original archive identities",requireSuccess: true,maxMiB: 4};
const own=readFiveOriginal(lane,suite),origin=workshopOriginal(parent.hosted.run,parent.hosted.job),a=origin.a;
assert.deepEqual([own.job.runner_group_name,own.a.workflow_run.head_branch,own.a.workflow_run.repository_id,own.a.workflow_run.head_repository_id],["GitHub Actions",own.run.head_branch,own.run.repository.id,own.run.head_repository.id]);
assert.deepEqual([a.id,a.size_in_bytes,a.digest],[parent.hosted.upload,parent.hosted.bytes,parent.hosted.digest]);
const once=s=>assert.equal(own.events.filter(v=>v===s).length,1,s);
const report=await withBoundedCandidateArchive(own.a,null,lane.maxMiB,async dir=>{
	assert.deepEqual(await readdir(dir),["delivery.json"]);const data=await readFile(join(dir,"delivery.json")),r=JSON.parse(data);assert.equal(data.toString(),canonicalJson(r));
	assert.deepEqual([r.verifier,r.product,r.parent,r.parentHosted],[verifier,workshopPackageProduct,sha256(raw),parent.hosted]);once("Installed Workshop settlements "+sha256(data));
	for(const {route,pass,...result} of r.rows)once(route+" "+pass+" installed Workshop settlements "+sha256(canonicalJson(result)));return r;
});
const lock=JSON.parse(git("show",workshopPackageProduct+":package-lock.json"));
const local=await withBoundedCandidateArchive(a,null,origin.lane.maxMiB,async dir=>{
	delete process.env.GH_TOKEN;delete process.env.GITHUB_TOKEN;
	const result=[];
	for(const row of parent.rows)for(const pass of ["first","second"])
	{
		const {route}=row,at=join(dir,route,pass),handoff=join(at,"handoff"),facts=await inspectWorkshopHandoff(handoff,JSON.parse(await readFile(join(at,"release.json"))),route,await readFile(join(at,"author/lean-bridge.hosts.json")));
		for(const [key,value] of Object.entries(facts))assert.deepEqual(value,row[key]);
		const hits=report.rows.filter(v=>v.route===route&&v.pass===pass);assert.equal(hits.length,1);const [record]=hits;
		const api=await workshopTaskInterface(handoff,facts),{named,react}=await runWorkshopSettlement({cwd,handoff,facts,tools: parent.toolchain,lock,hosted: record.named});
		result.push({route,pass,receipt: facts.receipt,component: facts.component,runtime: facts.runtime,api,node: named.node,react});
	}
	return result;
});
const positions=workshopSettlementPositions(parent,report,local);clean();
const hosted={run,job,attempt: 1,conclusion: own.job.conclusion,upload: own.a.id,bytes: own.a.size_in_bytes,digest: own.a.digest};
const receipt=canonicalJson({schemaVersion: 1,scope: "independent-fixed-workshop-settlements",product: workshopPackageProduct,verifier,hosted,log: sha256(own.log),report,local,positions});
await writeFile(resolve(out),receipt,{flag: "wx"});console.log("Verified "+positions.length+" installed Workshop task signatures: "+sha256(receipt));
