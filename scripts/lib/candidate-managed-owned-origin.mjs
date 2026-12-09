/** @file Authenticate the selected ecosystem, both clean builds and the five corresponding original uploads. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {checkUploadEvent,singleAttemptJob} from "./candidate-actions-upload.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";

export const managedOwnedVerifier="627aff6b1e0685fd1d442bdfa433eaf71ac919ac";
export const managedOwnedRoutes=["ordinary-full","ordinary-result-only","reviewed-full","reviewed-result-only"];
export const managedOwnedCounts={dotnet:{dotnet:190},jvm:{java:181,kotlin:177},php:{"php-native":180}};
const selections=[...managedOwnedRoutes,"observations"], good=n=>Number.isSafeInteger(n)&&n>0;

export function checkManagedOwnedOrigin(group,ids,run,job,artifacts,log) {
	assert.ok(Object.hasOwn(managedOwnedCounts,group) && [ids.run,ids.job].every(good));
	const verifier=managedOwnedVerifier, repo="seanmorris/lean-bridge";
	assert.deepEqual([run.id,job.id,run.repository.full_name,run.head_repository.full_name,run.path,run.event,run.head_branch],
		[ids.run,ids.job,repo,repo,".github/workflows/candidate-managed-owned-checks.yml","create","ci/vo1224-checked-"+group+"/"+verifier]);
	assert.deepEqual([run.head_sha,job.head_sha,job.run_id,run.run_attempt,job.run_attempt,run.status,job.status,run.conclusion,job.conclusion],
		[verifier,verifier,ids.run,1,1,"completed","completed","success","success"]);
	assert.equal(job.name,"Two clean installs of the selected managed checked-record package");
	assert.ok(job.labels.includes("ubuntu-24.04"));
	const step=name=>assert.deepEqual(job.steps.filter(s=>s.name===name).map(s=>s.conclusion),["success"],name);
	for(const name of ["Check out the verifier","Check out the immutable candidate","Verify both revisions and install only the selected host's prerequisites",
		"Rebuild and verify ordinary and reviewed packages twice in isolated installations","Retain both complete sets of observations"]) step(name);
	for(const r of managedOwnedRoutes) step("Retain "+r.replace("-"," ")+" archives");
	const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	const starts=events.filter(s=>s===group+"/first: starting four independently installed package trials" || s===group+"/second: starting four independently installed package trials");
	assert.deepEqual(starts,["first","second"].map(pass=>group+"/"+pass+": starting four independently installed package trials"));
	const readHash=prefix=>{const lines=events.filter(s=>s.startsWith(prefix));assert.equal(lines.length,1);const h=lines[0].slice(prefix.length);assert.match(h,/^[a-f0-9]{64}$/u);return h;};
	const builds=["first","second"].map(pass=>readHash(group+"/"+pass+" verified "));
	assert.equal(builds[0],builds[1]); const comparison=readHash("Verified two fresh managed checked-record trials: ");
	const sequence=[starts[0],group+"/first verified "+builds[0],starts[1],group+"/second verified "+builds[1],"Verified two fresh managed checked-record trials: "+comparison];
	assert.deepEqual(events.filter(v=>sequence.includes(v)),sequence);
	assert.equal(artifacts.length,5); assert.equal(new Set(artifacts.map(a=>a.id)).size,5);
	const uploads={};
	for(const r of selections) {
		const found=artifacts.filter(a=>a.name==="checked-"+group+"-"+r+"-"+verifier);assert.equal(found.length,1);
		const [a]=found;
		assert.deepEqual([a.workflow_run.id,a.workflow_run.head_sha,a.expired],[ids.run,verifier,false]);
		assert.ok(good(a.id) && good(a.size_in_bytes) && a.size_in_bytes<=(r==="observations"?32:96)*2**20);
		assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);
		assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at) && Date.parse(a.created_at)<=Date.parse(job.completed_at));
		checkUploadEvent(events,a); uploads[r]=a;
	}
	return {builds,comparison,uploads,log:sha256(log),hosted:{...ids,attempt:1}};
}

export function fetchManagedOwnedOrigin(group,ids) {
	assert.ok(Object.hasOwn(managedOwnedCounts,group) && [ids.run,ids.job].every(good));
	const api=p=>JSON.parse(corpusApi(p)), run=api("runs/"+ids.run), job=singleAttemptJob(api,run);
	assert.equal(job.id,ids.job);
	const list=api("runs/"+ids.run+"/artifacts?per_page=100");
	assert.deepEqual([list.total_count,list.artifacts.length],[5,5]);
	const artifacts=list.artifacts.map(a=>{assert.ok(good(a.id));const x=api("artifacts/"+a.id);assert.equal(x.id,a.id);return x;});
	return checkManagedOwnedOrigin(group,ids,run,job,artifacts,corpusApi("jobs/"+ids.job+"/logs"));
}
