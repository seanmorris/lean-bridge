/** @file Authenticate the original SDKs and optionally repeat both stock link interfaces in fresh installations. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkValueTrial,inspectValueBuild,nativeValueReference,valuesProduct} from "./lib/successor-native-values.mjs";
import {checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {replayNativeCallbackInstall} from "./lib/repaired-callback-sdk-install.mjs";
import {nativeValueDeliveries,repairedValueProducer,valueParents} from "./lib/repaired-native-value-deliveries.mjs";
import {repairedValueInputs} from "./lib/repaired-native-value-inputs.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkNativeValueRun} from "./lib/repaired-native-value-run.mjs";
import {nativeUnitImage} from "./lib/repaired-native-unit-installs.mjs";

const [suite,out,...args]=process.argv.slice(2),control=args[0]==="--rehearse-repair",repair=args[0]==="--repair",reinstall=control||repair;if(reinstall)args.shift();
const fixed=reinstall&&args[0]==="--private-client-path";
if(fixed)
{
	assert.equal(process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE,nativeUnitImage);
	args.shift();
}
const [saved,...more]=args;assert.ok(out&&!more.length&&!saved?.startsWith("--"));
const ref=await nativeValueReference(suite),verifier=repair?repairedValueProducer:"b1d4094c311b229a27bd3c75ed7a060b9152308f",repo="seanmorris/lean-bridge",product=repair?workshopPackageProduct:valuesProduct;
const api=p=>JSON.parse(corpusApi(p)),only=xs=>{assert.equal(xs.length,1);return xs[0];},tag="ci/vo1224-"+(repair?"repaired-":"")+"native-values/"+verifier;
const runId=repair?only(api("workflows/successor-native-values.yml/runs?head_sha="+verifier+"&event=create&per_page=100").workflow_runs.filter(r=>r.head_branch===tag)).id:48874426941,run=api("runs/"+runId);
assert.deepEqual([run.id,run.run_attempt,run.event,run.head_sha,run.head_branch,run.path,run.repository.full_name,run.head_repository.full_name],
	[runId,1,"create",verifier,tag,".github/workflows/successor-native-values.yml",repo,repo]);
const job=only(api("runs/"+runId+"/attempts/1/jobs?per_page=100").jobs.filter(j=>j.name===suite+" – stock pkg-config and CMake"));
assert.deepEqual([job.run_id,job.head_sha,job.status,job.conclusion],[runId,verifier,"completed","success"]);
for(const step of ["Prepare compilers and preflight the verifier checkout","Exercise the unchanged public callers before and after relocation","Retain both original runs and the distinct release archives"])
	assert.equal(only(job.steps.filter(s=>s.name===step)).conclusion,"success");
const name="native-values-"+suite+"-"+product,page=api("runs/"+runId+"/artifacts?per_page=100");
if(repair)checkNativeValueRun(run,page,suite);
else if(control)assert.deepEqual(page.artifacts.map(a=>a.name).sort(),Object.keys(valueParents).map(s=>"native-values-"+s+"-"+product).sort());
const a=api("artifacts/"+only(page.artifacts.filter(a=>a.name===name)).id);
assert.deepEqual([a.expired,a.workflow_run.id,a.workflow_run.head_sha,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],
	[false,runId,verifier,tag,run.repository.id,run.repository.id]);
const earlier=reinstall?await readFile(new URL("../docs/evidence/successor-c601940/native-values/"+suite+"-hosted.json",import.meta.url)):null;
const fresh=[],log=reinstall?corpusApi("jobs/"+job.id+"/logs"):null;
if(reinstall)
{
	assert.equal(sha256(earlier),valueParents[suite]);const h=JSON.parse(earlier).hosted;
	assert.equal(job.runner_group_name,"GitHub Actions");if(control)assert.deepEqual([run.status,run.conclusion],["completed","success"]);
	if(control)assert.deepEqual([a.id,a.size_in_bytes,a.digest,job.id],[h.upload,h.bytes,h.digest,h.job]);
	const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));checkUploadEvent(events,a);
	if(repair)assert.equal(events.filter(s=>s===suite+" repaired native value inputs "+repairedValueInputs[suite]).length,2);
}
const checked=await withBoundedCandidateArchive(a,saved,300,async root=>{
	const raw=await readFile(join(root,"comparison.json")),c=JSON.parse(raw),observed=new Set(),taps={},binaries={};
	assert.deepEqual([c.product,c.verifier,c.suite,c.test,c.rows.length,c.trials.length],[product,verifier,suite,ref.test,4,8]);
	if(repair)assert.equal(c.inputs,repairedValueInputs[suite]);
	for(const pass of ["first","second"])
	{
		const folder=join(root,pass);taps[pass]=sha256(await readFile(join(folder,"run.tap")));
		const rows=await inspectValueBuild(folder,suite,ref,async ({row,caller,selected})=>{
			const {trial}=only(c.trials.filter(t=>t.pass===pass&&t.path===row.path&&t.profile===row.profile));
			binaries[[pass,row.path,row.profile].join("/")]=trial.binaries;
			if(reinstall&&pass==="first")
			{
				const counts=ref.rows.find(x=>x.path===row.path&&x.profile===row.profile).executed;
				const req={...row,valueSuite: suite,...suite==="collections"?{summary: "collection-ok:"+[counts.checks,counts.calls,counts.rejected,counts.allocationFailures].join(":")}:{}};
				const file=join(root,"first",row.path,"handoff",row.archive.path),t=await replayNativeCallbackInstall(suite,req,file,caller,selected,null,undefined,fixed);
				if(fixed)assert.equal(t.clientBuildDirectory,"/tmp/callback-sdk-repro/app");
				checkValueTrial(t,row,suite,selected);fresh.push({path: row.path,profile: row.profile,selected,trial: t});
				console.log(suite,row.path,row.profile,"both independently linked clients passed after relocation");
			}
			for(const p of row.positions)observed.add(p);return trial;
		},join(root,"first"));
		assert.deepEqual(rows,c.rows);
	}
	return {comparison: sha256(raw),taps,rows: c.rows,binaries,observedPositions: [...observed].sort()};
});
const hosted={run: runId,attempt: 1,job: job.id,upload: a.id,digest: a.digest,bytes: a.size_in_bytes};
const original={product,verifier,suite,hosted,...checked};
if(control)
{assert.deepEqual(original,JSON.parse(earlier));assert.equal(fresh.length,4);}
const result=control?{scope: "historical-native-value-install-controls",suite,parent: sha256(earlier),hosted,log: sha256(log),fresh}:repair?{...original,scope: "repaired-native-value-installs",parent: sha256(earlier),hosted: {...hosted,conclusion: job.conclusion},log: sha256(log),inputs: repairedValueInputs[suite],fresh}:original;
if(reinstall)nativeValueDeliveries(earlier,result,control);
await writeFile(resolve(out),canonicalJson(result),{flag: "wx"});
console.log(suite+": authenticated four SDKs, both builds, both stock integrations and "+checked.observedPositions.length+" witnessed positions");
