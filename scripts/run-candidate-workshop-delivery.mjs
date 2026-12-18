/** @file Install the already accepted Workshop archives; test real pending task delivery without rebuilding Lean or Wasm. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,rename,stat,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fiveOriginal} from "./lib/candidate-five-origin.mjs";
import {inspectWorkshopHandoff} from "./lib/candidate-workshop-handoff.mjs";
import {runFiveBrowserEngines} from "./lib/candidate-five-browser.mjs";

const [candidate,dest,mode,...rest]=process.argv.slice(2);assert.ok(candidate && dest && (!mode || mode==="--node-only") && !rest.length);
const output=resolve(dest),cwd=await realpath(candidate),local=fileURLToPath(new URL("../",import.meta.url));
const git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const req=createRequire(join(cwd,"package.json")),load=p=>import(pathToFileURL(join(cwd,p)).href);
const {withInstalledThreadedWorkshop,deployThreadedWorkshop}=await load("tests/helpers/javascript-threaded-delivery-clients.mjs"),{startSiteServer}=await load("site/serve.mjs");
const version=req("typescript/package.json").version,compiler=req.resolve("typescript/bin/tsc"),sources={},files={};
for(const p of ["client.mjs","observe.d.mts","observe.mjs","node.mjs","typed.mts","react.mjs","worker.mjs"])
{files[p]=await readFile(join(local,"tests/fixtures/candidate-workshop-delivery",p));sources[p]=sha256(files[p]);}
const parentBytes=execFileSync("git",["show","HEAD:docs/evidence/candidate-226b7fe8/npm-workshop-objects.json"],{cwd: local}),parent=sha256(parentBytes),previous=JSON.parse(parentBytes);
assert.equal(parent,"53931fff5a67aa4f3ed64e259a2fdf96add833e14976444fa05bc03bc6da8fe8");
const {a,lane}=fiveOriginal("npm-workshop-objects",48122003415);assert.deepEqual([a.id,a.digest,a.size_in_bytes],[previous.hosted.upload,previous.hosted.digest,previous.hosted.bytes]);
const expected={turnWhilePending: true,reason: "operation-cancelled",cancelledSettlements: 1,lateInspections: 0,recovered: 42,completedCancel: false};
const progress=obs=>assert.deepEqual(obs,{page: expected,react: expected,worker: expected,unmount: {requested: true,updates: 0,reason: "operation-cancelled"}});
const fromFile=async p=>JSON.parse(await readFile(p)),rows=[];
await withBoundedCandidateArchive(a,null,lane.maxMiB,async root=>{
	delete process.env.GH_TOKEN;delete process.env.GITHUB_TOKEN;
	for(const route of ["ordinary","reviewed"])
	{
		const row=previous.rows.find(x=>x.route===route),dir=join(root,route,"first");
		for(const pass of ["first","second"])
		{
			const d=join(root,route,pass),v=await inspectWorkshopHandoff(join(d,"handoff"),await fromFile(join(d,"release.json")),route,await readFile(join(d,"author/lean-bridge.hosts.json")));
			for(const [key,value] of Object.entries(v)) assert.deepEqual(value,row[key],key);
		}
		const result=await withInstalledThreadedWorkshop(join(dir,"handoff"),route,async({root: install,app,site,env,copy,metadata,frameworkVersions})=>{
			assert.equal(copy.receiptSha256,row.receipt);assert.equal(metadata.sourceTreeSha256,row.sourceTree);
			const pkg=join(app,"node_modules/@lean-bridge/workshop-host-example");
			const ir=await fromFile(join(pkg,"metadata/binding-ir.json")),decl=ir.declarations.find(v=>v.name==="map_box");
			assert.equal(decl.resultMode,"promise");assert.ok(decl.effects.includes("async") && decl.effects.includes("host-call"));
			const dts=await readFile(join(pkg,"index.d.ts"));assert.equal(sha256(dts),row.declarations);
			for(const [p,b] of Object.entries(files)) await writeFile(join(app,p),b,{flag: "wx"});
			await writeFile(join(app,"tsconfig.json"),canonicalJson({files: ["typed.mts"],compilerOptions: {strict: true,types: [],module: "NodeNext",target: "ES2022",lib: ["ES2024","DOM"]}}),{flag: "wx"});
			const run=(path,...args)=>execFileSync(process.execPath,args,{cwd: path,env,encoding: "utf8",timeout: 90000});
			run(app,compiler,"-p","tsconfig.json");const emitted=sha256(await readFile(join(app,"typed.mjs")));
			const moved=join(install,"relocated"),runs=[];
			for(const path of [app,moved])
			{
				if(path===moved) await rename(app,moved);
				const node=JSON.parse(run(path,"node.mjs")),typescript=JSON.parse(run(path,"typed.mjs"));
				assert.deepEqual(node,expected);assert.deepEqual(typescript,expected);runs.push({relocated: path===moved,node,typescript});
			}
			if(mode) return {runs,emitted};
			await writeFile(join(moved,"index.html"),'<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><div id="component"></div><script>globalThis.recordReady=Promise.withResolvers()</script><script type="module">import("./react.mjs").then(m=>recordReady.resolve(m.exercisePage),recordReady.reject)</script>',{flag: "wx"});
			const deployed=await deployThreadedWorkshop(moved,site);assert.deepEqual(deployed,[row.core,row.main].sort());
			await assert.rejects(stat(moved),{code: "ENOENT"});
			const engines=await runFiveBrowserEngines(site,req("playwright"),startSiteServer,progress,true);
			return {runs,emitted,deployed,engines,frameworkVersions};
		});
		rows.push({route,sourceTree: row.sourceTree,component: row.component,runtime: row.runtime,receipt: row.receipt,...result});
		console.log(route+" ran installed Workshop delivery "+sha256(canonicalJson(result)));
	}
});
const verifier=process.env.GITHUB_SHA??null;if(!mode) assert.match(verifier,/^[a-f0-9]{40}$/u);
clean();const report=canonicalJson({schemaVersion: 1,scope: mode?"workshop-task-node-only":"installed-workshop-task-delivery",candidate: corpusCandidate,verifier,parent,sources,typescript: version,node: process.version,compiler: sha256(await readFile(req.resolve("typescript/lib/_tsc.js"))),rows});
await writeFile(output,report,{flag: "wx"});console.log("Workshop task delivery: "+sha256(report));
