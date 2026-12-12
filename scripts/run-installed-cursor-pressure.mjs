/** @file Exercise both independent builds of the async cursor from each author; historical controls never qualify a repaired release. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {inspectGapArchive} from "./lib/candidate-npm-gap-archives.mjs";
import {executeNpmGapConsumers} from "./lib/candidate-npm-gap-execute.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {gapOrigins,originalNpmGapRelease} from "./lib/candidate-npm-gap-origin.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkInstalledCursorPressure,pressureSources} from "./lib/installed-cursor-pressure.mjs";
import {cursorPressureFiles} from "./lib/candidate-npm-gap-clients.mjs";
const [mode,checkout,dest,root,...extra]=process.argv.slice(2),historical=mode==="--historical";
assert.ok(checkout&&!extra.length&&(mode==="--preflight"?!dest&&!root:dest&&(historical?!root:mode==="--hosted"&&root)));
const cwd=await realpath(checkout),clean=()=>{
	assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim(),workshopPackageProduct);
	assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd}).length,0);
};clean();
const previous=await readFile(new URL("../docs/evidence/candidate-226b7fe8/npm-workshop-cursor.json",import.meta.url));
assert.equal(sha256(previous),"bfe80d99083d0d29d4a199dc78004e5b477dfc1a95fadb71c60d4271248525de");
for(const [name,path] of Object.entries(cursorPressureFiles))assert.equal(sha256(await readFile(new URL("../"+path,import.meta.url))),pressureSources[name],name);
if(mode==="--preflight")
{console.log("Verified cursor pressure callers and original author receipt");process.exit(0);}
const product=historical?corpusCandidate:workshopPackageProduct,verifier=historical?gapOrigins.Workshop.verifier:process.env.GITHUB_SHA;
assert.match(verifier,/^[0-9a-f]{40}$/u);
const run=async dir=>{
	const bytes=await readFile(join(dir,"builds.json")),builds=JSON.parse(bytes);
	assert.equal(bytes.toString(),canonicalJson(builds));assert.deepEqual([builds.schemaVersion,builds.candidate,builds.verifier,builds.scope],[1,product,verifier,"twice-built-npm-Workshop"]);
	assert.deepEqual(builds.rows.map(r=>[r.module,r.route]),[["Workshop","ordinary"],["Workshop","reviewed"]]);
	const rows=[];
	for(const f of builds.rows)for(const pass of ["first","second"])
	{
		const set=join(dir,"Workshop",f.route,pass);assert.deepEqual(await inspectGapArchive(set,"Workshop",f.route),f);
		const row={route: f.route,pass,receipt: f.receipt};
		for(const group of ["node","browser"])
		{
			const work=await mkdtemp(join(tmpdir(),"lb-cursor-pressure-"));
			try
			{
				row[group]=await executeNpmGapConsumers({cwd,work,module: "Workshop",set,facts: f,nodeOnly: group==="node",named: true,cursorPressure: true});
				console.log(f.route+" "+pass+" "+group+" cursor pressure "+sha256(canonicalJson(row[group])));
			}
			finally
			{await rm(work,{recursive: true});}
		}
		rows.push(row);
	}
	return {scope: historical?"historical-installed-cursor-pressure":"repaired-installed-cursor-pressure",product,verifier,builds,rows};
};
let result;
if(historical)
{
	const {a,events,log}=originalNpmGapRelease("Workshop"),prev=JSON.parse(previous).local.original;
	assert.deepEqual([a.id,a.digest,sha256(log)],[prev.upload,prev.digest,prev.log]);
	result=await withBoundedCandidateArchive(a,null,64,async dir=>{
		const raw=await readFile(join(dir,"builds.json"));assert.equal(sha256(raw),prev.report);assert.equal(events.filter(e=>e==="Workshop exact releases "+prev.report).length,1);
		assert.deepEqual(JSON.parse(raw).rows,prev.builds);return run(dir);
	});result.original={run: prev.run,job: prev.job,upload: a.id,digest: a.digest,log: prev.log};
}
else result=await run(await realpath(root));
checkInstalledCursorPressure(previous,result,historical);
clean();const out=canonicalJson(result);await writeFile(dest,out,{flag: "wx"});console.log("Workshop cursor pressure "+sha256(out));
