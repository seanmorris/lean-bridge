/** @file Repeat the five installed Workshop clients from both archived builds, without borrowing hosted browser results. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath} from "node:fs/promises";
import {createRequire} from "node:module";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {inspectWorkshopHandoff} from "./lib/candidate-workshop-handoff.mjs";
import {replayWorkshopObjectClients,workshopFiles} from "./lib/candidate-workshop-objects.mjs";
import {installSuccessorNpmSetByName} from "./lib/successor-npm-name-install.mjs";
import {runNamedExchangeBrowsers} from "./lib/successor-npm-exchange-browser.mjs";
import {independentExchangeReact} from "./lib/successor-npm-exchange-clients.mjs";
import {workshopOriginal} from "./lib/successor-workshop-origin.mjs";
import {checkSettlementSources,runWorkshopSettlement,workshopTaskInterface} from "./lib/successor-workshop-settlement.mjs";
import {repairedWorkshopCases,repairedWorkshopSettlementCases} from "./lib/workshop-package-repair-observations.mjs";

const [checkout,suite,...extra]=process.argv.slice(2);
assert.ok(checkout&&["objects","settlements"].includes(suite)&&!extra.length);
const evidence=new URL("../docs/evidence/package-repair-f3376a0/",import.meta.url);
const raw=await readFile(new URL("npm-workshop-objects-hosted.json",evidence));
const task=await readFile(new URL("workshop-settlements-hosted.json",evidence));
assert.equal(repairedWorkshopCases(raw).length,40);
assert.equal(repairedWorkshopSettlementCases(raw,task).length,20);
const parent=JSON.parse(raw),settlement=JSON.parse(task),cwd=await realpath(checkout);
const git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{
	assert.equal(git("rev-parse","HEAD").toString().trim(),parent.candidate);
	assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
};
clean();
const blob=path=>git("show",parent.candidate+":"+path);
const lock=JSON.parse(blob("package-lock.json")),req=createRequire(join(cwd,"package.json"));
assert.equal(process.version,parent.toolchain.node);
assert.equal(req("playwright/package.json").version,parent.toolchain.playwright);
assert.deepEqual(settlement.report.toolchain,parent.toolchain);
await checkSettlementSources();
const files=Object.fromEntries(Object.entries(workshopFiles).map(([name,src])=>[name,"javascript-threaded-host-callbacks/"+src]));
const pkg="@lean-bridge/workshop-host-example";
const {a,lane,log}=workshopOriginal(parent.hosted.run,parent.hosted.job);
assert.deepEqual([a.id,a.digest,a.size_in_bytes,sha256(log)],[parent.hosted.upload,parent.hosted.digest,parent.hosted.bytes,parent.log]);
const rows=await withBoundedCandidateArchive(a,null,lane.maxMiB,async root=>{
	delete process.env.GH_TOKEN;delete process.env.GITHUB_TOKEN;
	const comparison=await readFile(join(root,"comparison.json"));
	assert.equal(sha256(comparison),parent.comparison);
	const original=JSON.parse(comparison),results=[];
	for(const route of ["ordinary","reviewed"])for(const pass of ["first","second"])
	{
		const dir=join(root,route,pass),handoff=join(dir,"handoff");
		const release=JSON.parse(await readFile(join(dir,"release.json")));
		const facts=await inspectWorkshopHandoff(handoff,release,route,await readFile(join(dir,"author/lean-bridge.hosts.json")));
		const baseline=parent.named.rows.find(row=>row.route===route&&row.pass===pass);
		assert.deepEqual(facts,baseline.facts);
		let result;
		if(suite==="objects")
		{
			const observed=await readFile(join(dir,"observations.json"));
			assert.equal(observed.toString(),canonicalJson(original.rows[route]));
			const {consumers}=original.rows[route];
			const node=await replayWorkshopObjectClients(handoff,consumers,cwd,blob,parent.toolchain,installSuccessorNpmSetByName);
			const report={...consumers,sourceHashes: parent.named.sourceHashes,installedBytes: consumers.deployed};
			const browsers=await runNamedExchangeBrowsers({cwd,handoff,files,pkg,report,engines: consumers.engines,workshop: true});
			const react=await independentExchangeReact(cwd,handoff,pkg,lock);
			assert.deepEqual(react,parent.rows.find(row=>row.route===route).react);
			result={route,pass,facts,observed: sha256(observed),named: {node,browsers,receipt: facts.receipt}};
		}
		else
		{
			const api=await workshopTaskInterface(handoff,facts);
			const {named,react}=await runWorkshopSettlement({cwd,handoff,facts,tools: parent.toolchain,lock});
			result={route,pass,receipt: facts.receipt,component: facts.component,runtime: facts.runtime,api,named,react};
		}
		results.push(result);
		console.log(route+" "+pass+" "+suite+": "+sha256(canonicalJson(result)));
	}
	return results;
});
clean();
assert.deepEqual(rows,suite==="objects"?parent.named.rows:settlement.report.rows);
console.log("Matched all four Workshop "+suite+" installations: "+sha256(canonicalJson(rows)));
