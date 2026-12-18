/** @file Reinstall four original threaded Workshop handoffs; reject a successful build without the in-flight demand observation. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {readFile,readdir,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {originalNpmGapRelease,repairedCursorProducer} from "./lib/candidate-npm-gap-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkInstalledCursorPressure,compareCursorPressure} from "./lib/installed-cursor-pressure.mjs";
const [runId,jobId,checkout,dest,...extra]=process.argv.slice(2);assert.ok(checkout&&dest&&!extra.length);
const cwd=await realpath(checkout),run=Number(runId),job=Number(jobId),{a,log,events}=originalNpmGapRelease("Workshop",{run,job});
const previous=await readFile(new URL("../docs/evidence/candidate-226b7fe8/npm-workshop-cursor.json",import.meta.url)),once=s=>assert.equal(events.filter(e=>e===s).length,1,s);
const r=await withBoundedCandidateArchive(a,null,64,async root=>{
	assert.deepEqual((await readdir(root)).sort(),["Workshop","builds.json","pressure.json"]);
	const load=async file=>{const raw=await readFile(join(root,file),"utf8"),v=JSON.parse(raw);assert.equal(raw,canonicalJson(v));return v;};
	const builds=await load("builds.json"),hosted=await load("pressure.json"),hash=x=>sha256(canonicalJson(x));
	checkInstalledCursorPressure(previous,hosted,false);assert.deepEqual(hosted.builds,builds);assert.equal(hosted.verifier,repairedCursorProducer);
	once("Workshop exact releases "+hash(builds));once("Workshop cursor pressure "+hash(hosted));
	for(const f of builds.rows)once("Workshop "+f.route+" repeated release "+hash(f));
	for(const row of hosted.rows)for(const group of ["node","browser"])once(row.route+" "+row.pass+" "+group+" cursor pressure "+hash(row[group]));
	const out=join(root,"independent.json"),env={...process.env,GITHUB_SHA: repairedCursorProducer};delete env.GITHUB_TOKEN;delete env.GH_TOKEN;
	process.stdout.write(runCleanStockApplication(process.execPath,[fileURLToPath(new URL("./run-installed-cursor-pressure.mjs",import.meta.url)),"--hosted",cwd,out,root],{cwd,env,timeout: 900000}));
	const independent=await load("independent.json");checkInstalledCursorPressure(previous,independent,false);compareCursorPressure(hosted,independent);
	return {scope: "reinstalled-repaired-cursor-pressure",hosted,independent,provenance: {run,job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)}};
});const raw=canonicalJson(r);await writeFile(dest,raw,{flag: "wx"});console.log("Independent cursor release "+sha256(raw));
