/** @file Recheck the original archive closure and loader records, without running code from the uploaded SDK. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {inspectValueBuild,nativeValueReference,valuesProduct} from "./lib/successor-native-values.mjs";

const [suite,out,saved,...more]=process.argv.slice(2);assert.ok(out&&!more.length);
const ref=await nativeValueReference(suite),runId=48874426941,verifier="b1d4094c311b229a27bd3c75ed7a060b9152308f",repo="seanmorris/lean-bridge";
const api=p=>JSON.parse(corpusApi(p)),only=xs=>{assert.equal(xs.length,1);return xs[0];},run=api("runs/"+runId),tag="ci/vo1224-native-values/"+verifier;
assert.deepEqual([run.id,run.run_attempt,run.event,run.head_sha,run.head_branch,run.path,run.repository.full_name,run.head_repository.full_name],
	[runId,1,"create",verifier,tag,".github/workflows/successor-native-values.yml",repo,repo]);
const job=only(api("runs/"+runId+"/attempts/1/jobs?per_page=100").jobs.filter(j=>j.name===suite+" – stock pkg-config and CMake"));
assert.deepEqual([job.run_id,job.head_sha,job.status,job.conclusion],[runId,verifier,"completed","success"]);
for(const step of ["Prepare compilers and preflight the verifier checkout","Exercise the unchanged public callers before and after relocation","Retain both original runs and the distinct release archives"])
	assert.equal(only(job.steps.filter(s=>s.name===step)).conclusion,"success");
const name="native-values-"+suite+"-"+valuesProduct,a=api("artifacts/"+only(api("runs/"+runId+"/artifacts?per_page=100").artifacts.filter(a=>a.name===name)).id);
assert.deepEqual([a.expired,a.workflow_run.id,a.workflow_run.head_sha,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],
	[false,runId,verifier,tag,run.repository.id,run.repository.id]);
const checked=await withBoundedCandidateArchive(a,saved,300,async root=>{
	const raw=await readFile(join(root,"comparison.json")),c=JSON.parse(raw),observed=new Set(),taps={},binaries={};
	assert.deepEqual([c.product,c.verifier,c.suite,c.test,c.rows.length,c.trials.length],[valuesProduct,verifier,suite,ref.test,4,8]);
	for(const pass of ["first","second"])
	{
		const folder=join(root,pass);taps[pass]=sha256(await readFile(join(folder,"run.tap")));
		const rows=await inspectValueBuild(folder,suite,ref,async ({row})=>{
			const {trial}=only(c.trials.filter(t=>t.pass===pass&&t.path===row.path&&t.profile===row.profile));
			binaries[[pass,row.path,row.profile].join("/")]=trial.binaries;
			for(const p of row.positions)observed.add(p);return trial;
		},join(root,"first"));
		assert.deepEqual(rows,c.rows);
	}
	return {comparison: sha256(raw),taps,rows: c.rows,binaries,observedPositions: [...observed].sort()};
});
const hosted={run: runId,attempt: 1,job: job.id,upload: a.id,digest: a.digest,bytes: a.size_in_bytes};
await writeFile(resolve(out),canonicalJson({product: valuesProduct,verifier,suite,hosted,...checked}),{flag: "wx"});
console.log(suite+": authenticated four SDKs, both builds, both stock integrations and "+checked.observedPositions.length+" witnessed positions");
