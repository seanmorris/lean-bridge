/** @file Reuse the already built Workshop releases for an independent ordinary and cancelled task in five applications. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fiveOriginal} from "./lib/candidate-five-origin.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {inspectWorkshopHandoff} from "./lib/candidate-workshop-handoff.mjs";
import {deliverySources,workshopParent} from "./lib/candidate-workshop-delivery-receipt.mjs";
import {workshopOriginal} from "./lib/successor-workshop-origin.mjs";
import {workshopInstalledPositions} from "./lib/successor-workshop-object-positions.mjs";
import {checkSettlementSources,runWorkshopSettlement,plainSettlementEntry,workshopTaskInterface} from "./lib/successor-workshop-settlement.mjs";

const [checkout,input,output,...extra]=process.argv.slice(2),historical=input==="--frozen-control",preflight=input==="--preflight";
assert.ok(checkout&&input&&!extra.length);assert.equal(Boolean(output),!historical&&!preflight);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};
clean();await checkSettlementSources();if(preflight)
{console.log("Workshop cancellation callers and closed-feed inputs verified");process.exit(0);}
const lock=JSON.parse(git("show",workshopPackageProduct+":package-lock.json")),dest=output?resolve(output):null;
const bytes=historical?execFileSync("git",["show","HEAD:docs/evidence/candidate-226b7fe8/npm-workshop-objects.json"],{cwd: new URL("../",import.meta.url)}):await readFile(resolve(input));
const parent=JSON.parse(bytes),parentDigest=sha256(bytes);assert.equal(bytes.toString(),canonicalJson(parent));
if(historical)assert.equal(parentDigest,workshopParent);else assert.equal(workshopInstalledPositions(parent).length,40);
const {a,lane}=historical?fiveOriginal("npm-workshop-objects",48122003415):workshopOriginal(parent.hosted.run,parent.hosted.job);
assert.deepEqual([a.id,a.size_in_bytes,a.digest],[parent.hosted.upload,parent.hosted.bytes,parent.hosted.digest]);
const v=process.env.GITHUB_SHA;if(!historical)assert.match(v,/^[a-f0-9]{40}$/u);
const rows=await withBoundedCandidateArchive(a,null,lane.maxMiB,async root=>{
	delete process.env.GH_TOKEN;delete process.env.GITHUB_TOKEN;
	const rows=[];
	for(const origin of parent.rows)
	{
		const {route}=origin;let first;
		for(const pass of ["first","second"])
		{
			const dir=join(root,route,pass),handoff=join(dir,"handoff");
			const facts=await inspectWorkshopHandoff(handoff,JSON.parse(await readFile(join(dir,"release.json"))),route,await readFile(join(dir,"author/lean-bridge.hosts.json")));
			for(const [k,value] of Object.entries(facts))assert.deepEqual(value,origin[k],k);
			const api=await workshopTaskInterface(handoff,facts),{named,react}=await runWorkshopSettlement({cwd,handoff,facts,tools: parent.toolchain,lock});
			const result={receipt: facts.receipt,component: facts.component,runtime: facts.runtime,api,named,react};
			if(first)assert.deepEqual(result,first);first=result;rows.push({route,pass,...result});
			console.log(route+" "+pass+" installed Workshop settlements "+sha256(canonicalJson(result)));
		}
	}
	return rows;
});
clean();
if(historical)console.log("Historical task and cancellation controls passed in all five hosts, twice per route; zero successor evidence");
else
{
	const report=canonicalJson({schemaVersion: 1,scope: "successor-stock-workshop-settlements",product: workshopPackageProduct,verifier: v,parent: parentDigest,parentHosted: parent.hosted,toolchain: parent.toolchain,sources: deliverySources,plainEntry: plainSettlementEntry,rows});
	await writeFile(dest,report,{flag: "wx"});console.log("Installed Workshop settlements "+sha256(report));
}
