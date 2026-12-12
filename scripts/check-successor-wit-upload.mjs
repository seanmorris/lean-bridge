/** @file Authenticate the hosted WIT jobs and reconcile each recorded deployment against the actual SDK bytes without executing uploaded code. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {witQualification,witReference,witRoutes} from "./lib/successor-wit-fixtures.mjs";
import {installWitSdk} from "./lib/successor-wit-install.mjs";
import {reinstallWitSdk} from "./lib/repaired-wit-sdk-consumer.mjs";
import {compareWitReinstall,repairedWitProducer,witSdkParents} from "./lib/repaired-wit-deliveries.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkUploadEvent} from "./lib/candidate-actions-upload.mjs";

const [suite,dest,...args]=process.argv.slice(2),control=args.at(-1)==="--rehearse";
if(control)args.pop();
const mode=["--unified","--repair"].includes(args.at(-1))?args.pop():undefined,[saved]=args,repair=mode==="--repair";
if(control)assert.equal(mode,"--unified","Rehearse only on the earlier complete release");
assert.ok(dest && args.length<=1 && !saved?.startsWith("--"),"Expected suite, new receipt path, optional original ZIP, [--unified | --repair] and optional --rehearse");
const ref=await witReference(suite),repo="seanmorris/lean-bridge",json=p=>JSON.parse(corpusApi(p)),only=xs=>{assert.equal(xs.length,1);return xs[0];};
const selection=repair?{product:workshopPackageProduct,verifier:repairedWitProducer,prefix:"ci/vo1224-repaired-wit-sdk/"}:witQualification(mode);
const {product:witProduct,verifier,prefix}=selection,tag=prefix+verifier;
const runId=repair?only(json("workflows/successor-wit-sdk.yml/runs?head_sha="+verifier+"&event=create&per_page=100").workflow_runs.filter(r=>r.head_branch===tag)).id:selection.runId;
const run=json("runs/"+runId);
assert.deepEqual([run.id,run.run_attempt,run.event,run.head_branch,run.head_sha,run.path],[runId,1,"create",tag,verifier,".github/workflows/successor-wit-sdk.yml"]);
assert.deepEqual([run.repository.full_name,run.head_repository.full_name],[repo,repo]);
const job=only(json("runs/"+runId+"/attempts/1/jobs?per_page=100").jobs.filter(j=>j.name===suite+" – two builds, two authoring routes, three deployment states"));
assert.deepEqual([job.run_id,job.head_sha,job.status,job.conclusion],[runId,verifier,"completed","success"]);
for(const step of ["Build authentic SDKs twice and exercise stock consumers after a physical move","Retain original handoffs, TAP, and library selections"])
	assert.equal(only(job.steps.filter(s=>s.name===step)).conclusion,"success");
const candidates=json("runs/"+runId+"/artifacts?per_page=100").artifacts,archive=json("artifacts/"+only(candidates.filter(a=>a.name==="successor-"+suite+"-"+witProduct)).id);
const extra={};
if(repair)
{
	assert.deepEqual([run.status,run.conclusion,job.runner_group_name],["completed","success","GitHub Actions"]);
	assert.deepEqual(candidates.map(a=>a.name).sort(),Object.keys(witSdkParents).map(s=>"successor-"+s+"-"+witProduct).sort());
	const buf=corpusApi("jobs/"+job.id+"/logs"),events=buf.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	checkUploadEvent(events,archive);extra.log=sha256(buf);extra.inputs=witSdkParents[suite][1];
	assert.equal(events.filter(e=>e===suite+" repaired inputs "+extra.inputs).length,1);
	for(const pass of ["first","second"])for(const route of witRoutes)assert.equal(events.filter(e=>e.startsWith([suite,pass,route].join("/")+": ")&&e.endsWith(" checks at each of three locations; all six libraries matched")).length,1);
}
assert.deepEqual([archive.expired,archive.workflow_run.id,archive.workflow_run.head_sha,archive.workflow_run.head_branch],[false,runId,verifier,tag]);
assert.deepEqual([archive.workflow_run.repository_id,archive.workflow_run.head_repository_id],[run.repository.id,run.repository.id]);
const output=await withBoundedCandidateArchive(archive,saved,300,async root=>{
	const file=p=>readFile(join(root,p)),comparison=await file("comparison.json"),c=JSON.parse(comparison),deployment=await file("deployment.json"),d=JSON.parse(deployment);
	assert.deepEqual([c.product,c.verifier,c.suite,c.rows.map(r=>r.route)],[witProduct,verifier,suite,witRoutes]);
	assert.equal(c.test,suite==="wit-structured-callables"?"07979810765e91bc60fbf48545c4aaade051924957acd6865bf42815d7c0363e":ref.original.test);
	assert.deepEqual([d.schemaVersion,d.product,d.verifier,d.suite,d.host.libc,d.trials.length],[1,witProduct,verifier,suite,"glibc 2.39",4]);
	assert.notEqual(c.rows[0].archive.sha256,c.rows[1].archive.sha256);
	const taps={},positions=new Set(),routes={};
	for(const pass of ["first","second"])
	{
		const tap=await file(pass+"/run.tap");checkCorpusTap(tap.toString(),ref.options[3]);taps[pass]=sha256(tap);
		const {reports}=JSON.parse(await file(pass+"/report.json"));assert.deepEqual(reports.map(r=>r.path),witRoutes);
		for(const [i,route] of witRoutes.entries())
		{
			const row=ref.rows[i],built=c.rows[i],report=reports[i],dir=join(root,pass,route),artifactRoot=join(root,"first",route,"handoff");
			const {libraries,expected}=await installWitSdk({suite,ref,row,built,report,dir,artifactRoot,repair});
			assert.deepEqual([report.sourceRemovedBeforeInstallation,report.bindingIrSha256,report.modelSha256,report.sourceTreeSha256],[true,built.binding,built.model,row.sourceTree]);
			const trial=only(d.trials.filter(t=>t.pass===pass && t.route===route));
			assert.deepEqual([trial.receipt,trial.archive,trial.decoy,trial.caller],[built.receipt,built.archive.sha256,c.rows[1-i].archive.sha256,row.facts.caller]);
			assert.match(trial.binary,/^[a-f0-9]{64}$/u);assert.deepEqual(trial.stages.map(s=>s.stage),["installed","relocated","reoccupied"]);
			for(const s of trial.stages)
				assert.deepEqual([s.checks,s.selected,s.runpath,s.observation],[expected.checks,libraries,"$ORIGIN/../lib",built.observation]);
			if(pass==="first")routes[route]={...built,libraries,binaries: {}};
			routes[route].binaries[pass]=trial.binary;
			const add=(shape,pos)=>positions.add(["wit-wasi",shape,route,pos].join("/"));
			if(suite==="wit-collections")for(const shape of row.facts.fields)add(shape,"field");
			else
			{
				for(const f of ref.original.positions.scope)for(const pos of f.positions)add(f.shape,pos);
				for(const [shape,site] of Object.entries(ref.original.positions.identity??{}))add(shape,site.position);
			}
		}
	}
	const fresh=control||repair?await reinstallWitSdk(suite,ref,root,c):null;
	return {comparison: sha256(comparison),deployment: sha256(deployment),taps,routes,observedPositions: [...positions].sort(),...fresh?{fresh}:{}};
});
const hosted={run: runId,attempt: 1,job: job.id,upload: archive.id,bytes: archive.size_in_bytes,digest: archive.digest};
const result={product:witProduct,verifier,suite,hosted,...output,...extra,...control?{scope:"historical-wit-install-control"}:repair?{scope:"reinstalled-wit-sdk"}:{}};
if(repair||control)
{
	const previous=await readFile(new URL("../docs/evidence/successor-c601940/wit-sdk/"+suite+"-hosted.json",import.meta.url));
	const deliveries=compareWitReinstall(suite,previous,result,control);if(repair)result.deliveries=deliveries;
}
await writeFile(resolve(dest),canonicalJson(result),{flag:"wx"});
console.log(suite+": authenticated both authoring routes, 12 deployment runs and "+output.observedPositions.length+" observed positions");
