/** @file Preserve two independently compiled exact releases per npm author and a separate Gauge peer for offline consumers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {readNpmGapReview,prepareNpmGapProject} from "./lib/candidate-npm-gap-projects.mjs";
import {gapProjects,inspectGapArchive} from "./lib/candidate-npm-gap-archives.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [checkout,module,dest,...rest]=process.argv.slice(2),repair=rest.length===1&&rest[0]==="--repair";
assert.ok(["Pulls","Gauge","Workshop"].includes(module)&&checkout&&dest&&(!rest.length||repair&&module!=="Workshop"));
const product=repair?workshopPackageProduct:corpusCandidate;
const cwd=await realpath(checkout),out=resolve(dest),verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);assert.equal(process.cwd(),cwd);
const clean=()=>{assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim(),product);assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd}).length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p)).href),{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const preflight=dest==="--preflight",rows=[];if(!preflight) await mkdir(out);
for(const project of module==="Gauge"?["Inspector","Gauge"]:[module])
{
	for(const route of project==="Inspector"?["ordinary"]:["ordinary","reviewed"])
	{
		const builds=[],dir=join(out,project,route);if(!preflight) await mkdir(dir,{recursive: true});
		for(const pass of preflight?["source"]:["first","second"])
		{
			const scratch=await mkdtemp(join(tmpdir(),"lb-npm-gap-author-")),src=join(scratch,"author"),release=join(scratch,"release");
			try
			{
				await prepareNpmGapProject(cwd,src,project,route==="reviewed"?await readNpmGapReview(project):null);
				const inv=await inspectLeanProject(src);assert.equal(inv.sourceTreeSha256,gapProjects[project][route]);
				if(preflight) continue;
				console.log("Compiling "+project+" "+route+" "+pass);
				try
				{
					const bytes=execFileSync(process.execPath,[join(cwd,"scripts/lean-bridge.mjs"),"build","--project",src,"--target","npm","--output",release,"--json","--progress","none",...repair?["--no-cache"]:[]],{cwd,timeout: 600000,env: {...process.env,LEAN_BRIDGE_BUILD_BACKEND: "auto"}});
					if(repair)
					{
						const build=JSON.parse(bytes);assert.equal(build.cache.policy,"off");
						assert.equal(build.result.backend,"pinned-author-sdk");
					}
				}
				catch(error)
				{console.error(String(error.stdout??"").slice(-4000));throw error;}
				const set=join(dir,pass);await retainPackageSetEvidence(join(release,"packages/npm"),set);builds.push(await inspectGapArchive(set,project,route));
			}
			finally
			{await rm(scratch,{recursive: true});}
		}
		if(!preflight)
		{assert.deepEqual(builds[0],builds[1]);const row=builds[0];rows.push(row);console.log(project+" "+route+" repeated release "+sha256(canonicalJson(row)));}
	}
}
clean();if(preflight) console.log("Verified original and reviewed "+module+" author inputs");
else
{
	const [a,b]=rows.filter(r=>r.module===module);assert.notEqual(a.receipt,b.receipt);assert.notEqual(a.component.sha256,b.component.sha256);assert.notEqual(a.tree,b.tree);
	for(const r of rows) assert.deepEqual([r.runtime,r.main,r.runtimeIdentity],[a.runtime,a.main,a.runtimeIdentity]);
	const bytes=canonicalJson({schemaVersion: 1,scope: "twice-built-npm-"+module,candidate: product,verifier,rows});
	await writeFile(join(out,"builds.json"),bytes,{flag: "wx"});console.log(module+" exact releases "+sha256(bytes));
}
