/** @file Download one original repaired npm upload; rerun all five named clients without rebuilding any component. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {readFile,readdir,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {originalNpmGapRelease,repairedSyncGapProducer} from "./lib/candidate-npm-gap-origin.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {compareGapExecutions} from "./lib/repaired-npm-gap-deliveries.mjs";
const [module,runId,jobId,checkout,out,...extra]=process.argv.slice(2);assert.ok(["Pulls","Gauge"].includes(module)&&out&&checkout&&!extra.length);
const cwd=await realpath(checkout),run=Number(runId),job=Number(jobId),{a,log,events}=originalNpmGapRelease(module,{run,job});
const once=s=>assert.equal(events.filter(e=>e===s).length,1,s);
const result=await withBoundedCandidateArchive(a,null,80,async root=>{
	const raw=await readFile(join(root,"builds.json")),builds=JSON.parse(raw),hosted=await readFile(join(root,"clients.json")),h=JSON.parse(hosted);
	assert.deepEqual([canonicalJson(builds),canonicalJson(h)],[raw.toString(),hosted.toString()]);
	assert.deepEqual((await readdir(root)).sort(),[module,...module==="Gauge"?["Inspector"]:[],"builds.json","clients.json"].sort());
	once(module+" exact releases "+sha256(raw));once(module+" named consumers "+sha256(hosted));
	for(const b of builds.rows)once(b.module+" "+b.route+" repeated release "+sha256(canonicalJson(b)));
	for(const group of ["node","browser"])for(const r of h.groups[group])once(module+"/"+group+"/"+r.route+" named consumers "+sha256(canonicalJson(r)));
	const file=join(root,"independent.json"),env={...process.env,GITHUB_SHA: repairedSyncGapProducer};delete env.GITHUB_TOKEN;delete env.GH_TOKEN;
	process.stdout.write(runCleanStockApplication(process.execPath,[fileURLToPath(new URL("./qualify-repaired-npm-gap-consumers.mjs",import.meta.url)),cwd,module,root,file],{cwd,env,timeout: 900000}));
	const independent=JSON.parse(await readFile(file));compareGapExecutions(h,independent);
	return {builds,hosted: h,independent};
});
const provenance={run,job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const bytes=canonicalJson({scope: "replayed-repaired-named-sync-gap",product: workshopPackageProduct,verifier: repairedSyncGapProducer,module,provenance,...result});
await writeFile(resolve(out),bytes,{flag: "wx"});console.log(module+" independent named release "+sha256(bytes));
