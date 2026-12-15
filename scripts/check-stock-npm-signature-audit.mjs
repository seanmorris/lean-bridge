/** @file Bind one hosted signature replay to its first-attempt job, original handoffs and complete consumer observations. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {compareRecordClients} from "./lib/repaired-npm-record-clients.mjs";
import {npmSignatureSuites} from "./lib/successor-npm-signature-origin.mjs";

const [checkout,suite,out,...extra]=process.argv.slice(2),structural=suite==="structural-subtype";
assert.ok(out&&!extra.length&&(structural||npmSignatureSuites.includes(suite)));
const verifier="98d6f081f3d9176b71e4285d292a22faaf88f2e5",runId=49459390062;
const repo="seanmorris/lean-bridge",branch="ci/vo1224-stock-npm-signatures/"+verifier;
const api=path=>JSON.parse(corpusApi(path)),run=api("runs/"+runId);
const only=xs=>{assert.equal(xs.length,1);return xs[0];};
assert.deepEqual([run.id,run.head_sha,run.head_branch,run.event,run.run_attempt],[runId,verifier,branch,"create",1]);
assert.deepEqual([run.repository.full_name,run.head_repository.full_name,run.path],[repo,repo,".github/workflows/candidate-repaired-npm-clients.yml"]);
const jobs=api("runs/"+runId+"/attempts/1/jobs?per_page=100").jobs;
const job=only(jobs.filter(j=>j.name==="Guard installed signature clients / "+suite));
assert.deepEqual([job.run_id,job.run_attempt,job.head_sha,job.status,job.conclusion,job.runner_group_name],[runId,1,verifier,"completed","success","GitHub Actions"]);
const required=structural?["Exercise both structural Subtype author packages"]:["Reinstall both original authors","Reinstall both repaired authors"];
for(const name of ["Install only the locked consumer tools and browsers",...required,"Retain completed observations even when a sibling fails"])
	assert.equal(only(job.steps.filter(s=>s.name===name)).conclusion,"success");
const name="stock-npm-signatures-"+suite+"-"+verifier;
const a=only(api("runs/"+runId+"/artifacts?per_page=100").artifacts.filter(x=>x.name===name));
const source=a.workflow_run;
assert.deepEqual([source.id,source.head_sha,source.head_branch,source.repository_id,source.head_repository_id,a.expired],[runId,verifier,branch,run.repository.id,run.repository.id,false]);
const log=corpusApi("jobs/"+job.id+"/logs");
const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
checkUploadEvent(events,a);
const records=await withBoundedCandidateArchive(a,null,2,async root=>{
	assert.deepEqual((await readdir(root)).sort(),structural?["structural.json"]:["control.json","repair.json"]);
	if(structural)
	{
		const baseline=await readFile(new URL("../docs/evidence/package-repair-f3376a0/structural-npm.json",import.meta.url));
		assert.equal(sha256(baseline),"ab880daa338f834b2c48883b9f4fc1ad24ed6869e453768dbac0d8a2342bcdd9");
		const original=JSON.parse(baseline),bytes=await readFile(join(root,"structural.json")),actual=JSON.parse(bytes);
		assert.equal(sha256(bytes),sha256(canonicalJson(actual)));
		assert.equal(only(events.filter(e=>e.startsWith("Verified direct Subtype arguments in both author packages across five npm hosts: "))).split(": ").at(-1),sha256(bytes));
		const traces={};
		for(const [i,row] of original.rows.entries())
		{
			traces[row.route]=compareRecordClients(row.clients,actual.rows[i].clients);
			row.clients=actual.rows[i].clients;
		}
		assert.deepEqual(actual,original);
		return {structural: sha256(bytes),traces};
	}
	const results={},expected=[];
	for(const product of ["control","repair"])
	{
		const path=join(root,product+".json"),bytes=await readFile(path),r=JSON.parse(bytes);
		execFileSync(process.execPath,["scripts/replay-stock-npm-signature-clients.mjs","--verify",checkout,product,suite,path],{timeout: 300000});
		for(const route of ["ordinary-source","reviewed-ir"])
			expected.push([product,suite,route,"five named clients verified",r.traces[route].local].join(" "));
		expected.push("Installed signature process audit "+sha256(bytes));
		results[product]=r;
	}
	assert.deepEqual(events.filter(e=>e.startsWith("Installed signature process audit ")||e.includes(" five named clients verified ")),expected);
	return results;
});
const hosted={verifier,run: runId,job: job.id,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const bytes=canonicalJson({scope: "hosted-stock-npm-signature-process-audit",suite,hosted,records});
await writeFile(out,bytes,{flag: "wx"});
console.log(suite,"verified installed replay",sha256(bytes));
