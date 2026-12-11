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

const [suite,dest,...args]=process.argv.slice(2),mode=args.at(-1)==="--unified"?args.pop():undefined,[saved]=args;
assert.ok(dest && args.length<=1 && !saved?.startsWith("--"),"Expected suite, new receipt path, optional original ZIP and optional --unified");
const ref=await witReference(suite),{product: witProduct,verifier,runId,prefix}=witQualification(mode);
const tag=prefix+verifier,repo="seanmorris/lean-bridge",json=p=>JSON.parse(corpusApi(p));
const run=json("runs/"+runId),only=xs=>{assert.equal(xs.length,1);return xs[0];};
assert.deepEqual([run.id,run.run_attempt,run.event,run.head_branch,run.head_sha,run.path],[runId,1,"create",tag,verifier,".github/workflows/successor-wit-sdk.yml"]);
assert.deepEqual([run.repository.full_name,run.head_repository.full_name],[repo,repo]);
const job=only(json("runs/"+runId+"/attempts/1/jobs?per_page=100").jobs.filter(j=>j.name===suite+" – two builds, two authoring routes, three deployment states"));
assert.deepEqual([job.run_id,job.head_sha,job.status,job.conclusion],[runId,verifier,"completed","success"]);
for(const step of ["Build authentic SDKs twice and exercise stock consumers after a physical move","Retain original handoffs, TAP, and library selections"])
	assert.equal(only(job.steps.filter(s=>s.name===step)).conclusion,"success");
const candidates=json("runs/"+runId+"/artifacts?per_page=100").artifacts,archive=json("artifacts/"+only(candidates.filter(a=>a.name==="successor-"+suite+"-"+witProduct)).id);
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
			const {libraries,expected}=await installWitSdk({suite,ref,row,built,report,dir,artifactRoot});
			assert.deepEqual([report.sourceRemovedBeforeInstallation,report.bindingIrSha256,report.modelSha256,report.sourceTreeSha256],[true,row.binding,row.model,row.sourceTree]);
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
	return {comparison: sha256(comparison),deployment: sha256(deployment),taps,routes,observedPositions: [...positions].sort()};
});
const hosted={run: runId,attempt: 1,job: job.id,upload: archive.id,bytes: archive.size_in_bytes,digest: archive.digest};
await writeFile(resolve(dest),canonicalJson({product: witProduct,verifier,suite,hosted,...output}),{flag: "wx"});
console.log(suite+": authenticated both authoring routes, 12 deployment runs and "+output.observedPositions.length+" observed positions");
