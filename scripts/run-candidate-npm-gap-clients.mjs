/** @file Reinspect completed producer archives and exercise actual installs, never an author build tree. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {gapOrigins,originalNpmGapRelease} from "./lib/candidate-npm-gap-origin.mjs";
import {inspectGapArchive} from "./lib/candidate-npm-gap-archives.mjs";
import {executeNpmGapConsumers} from "./lib/candidate-npm-gap-execute.mjs";
import {checkGapRow} from "./lib/candidate-npm-gap-clients.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {compareNamedGap,syncGapParents} from "./lib/repaired-npm-gap-deliveries.mjs";
const [checkout,module,dest,mode,...extra]=process.argv.slice(2),browsers=mode==="--rehearse-named-browsers",named=mode==="--rehearse-named"||browsers,nodeOnly=Boolean(mode)&&!browsers;assert.ok(checkout && Object.hasOwn(gapOrigins,module) && dest && (!mode || mode==="--node-only" || named&&Object.hasOwn(syncGapParents,module)) && !extra.length);
const cwd=await realpath(checkout),out=resolve(dest),p=gapOrigins[module],verifier=process.env.GITHUB_SHA??null;if(!mode) assert.match(verifier,/^[0-9a-f]{40}$/u);
const clean=()=>{assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim(),named?workshopPackageProduct:corpusCandidate);assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd}).length,0);};clean();
const {a,job,log,events}=originalNpmGapRelease(module),once=s=>assert.equal(events.filter(x=>x===s).length,1,s);
const original={run: p.run,job: p.job,attempt: 1,conclusion: job.conclusion,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,verifier: p.verifier,log: sha256(log)};
const rows=[];await withBoundedCandidateArchive(a,null,64,async root=>{
	delete process.env.GH_TOKEN;delete process.env.GITHUB_TOKEN;
	const raw=await readFile(join(root,"builds.json")),report=JSON.parse(raw);assert.equal(canonicalJson(report),raw.toString());original.report=sha256(raw);once(module+" exact releases "+original.report);
	assert.deepEqual([report.schemaVersion,report.scope,report.candidate,report.verifier],[1,"twice-built-npm-"+module,corpusCandidate,p.verifier]);
	const projects=module==="Gauge"?["Inspector","Gauge"]:[module],builds=[];
	assert.deepEqual((await readdir(root)).sort(),[...projects,"builds.json"].sort());
	for(const project of projects) for(const route of project==="Inspector"?["ordinary"]:["ordinary","reviewed"])
	{
		const dir=join(root,project,route);assert.deepEqual((await readdir(dir)).sort(),["first","second"]);
		const first=await inspectGapArchive(join(dir,"first"),project,route);assert.deepEqual(await inspectGapArchive(join(dir,"second"),project,route),first);
		builds.push(first);once(project+" "+route+" repeated release "+sha256(canonicalJson(first)));
	}
	assert.deepEqual(report.rows,builds);original.builds=builds;
	const peer=builds.find(b=>b.module==="Inspector"),peerSet=peer?join(root,"Inspector/ordinary/first"):null;
	for(const facts of builds.filter(r=>r.module===module))
	{
		const work=await mkdtemp(join(tmpdir(),"lb-npm-gap-clients-"));
		try
		{
			const result=await executeNpmGapConsumers({cwd,work,module,set: join(root,module,facts.route,"first"),facts,peerSet,peer,nodeOnly,named});
			const row={route: facts.route,receipt: facts.receipt,...result};checkGapRow(module,row,facts,peer,nodeOnly);rows.push(row);console.log(module+" "+facts.route+" installed clients "+sha256(canonicalJson(row)));
		}
		finally
		{await rm(work,{recursive: true});}
	}
});clean();
if(named)compareNamedGap(module,{original,rows},await readFile(new URL("../docs/evidence/candidate-226b7fe8/npm-"+module.toLowerCase()+".json",import.meta.url)),true,browsers);
const raw=canonicalJson({schemaVersion: 1,scope: named?"historical-named-sync-gap-control":mode?"node-only-npm-gap":"installed-npm-gap",module,candidate: corpusCandidate,verifier,original,rows});
await writeFile(out,raw,{flag: "wx"});console.log(module+" installed receipt "+sha256(raw));
