/** @file Replay original package bytes, both terminal tests and the positive position witnesses for a single suite. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,realpath,writeFile } from "node:fs/promises";
import { join,resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";
import { corpusApi } from "./candidate-corpus-upload.mjs";
import { withBoundedCandidateArchive } from "./candidate-bounded-archive.mjs";
import { checkInstalledSuiteOrigin,installedArtifactName } from "./candidate-installed-origin.mjs";
import {checkUploadEvent,singleAttemptJob} from "./candidate-actions-upload.mjs";

/**
 * Reject a partial multi-suite run, a duplicate upload, or a successful sibling of a failed upload.
 *
 * @param lane - Pinned complete suite names and product/verifier identity.
 * @param list - GitHub artifact listing for the run.
 * @param job - Original job including per-suite upload conclusions.
 */
export function requireCompleteSuiteUploads(lane,list,job)
{
	assert.equal(list.artifacts.length,list.total_count);
	assert.deepEqual(list.artifacts.map(a=>a.name).sort(),lane.expectedUploads.map(s=>installedArtifactName(lane,s)).sort());
	for(const f of lane.expectedUploads)assert.deepEqual(job.steps.filter(s=>s.name==="Retain "+f+" originals").map(s=>s.conclusion),["success"]);
}

/**
 * Authenticate the original hosted job, its terminal uploads and the selected archive.
 *
 * @param lane - Expected immutable producer, tag, suite and host.
 * @param suite - Selected upload in this job.
 */
export function installedSuiteUpload(lane,suite)
{
	const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=lane.expectedUploads?singleAttemptJob(api,run):api("jobs/"+lane.job);
	assert.equal(run.status,"completed","Wait for terminal Actions evidence");
	const list=api("runs/"+run.id+"/artifacts?per_page=100"); assert.equal(list.artifacts.length,list.total_count);
	if(lane.expectedUploads)
		requireCompleteSuiteUploads(lane,list,job);
	else
	{assert.ok(list.total_count<=3);if(lane.only) assert.equal(list.total_count,1);}
	const matching=list.artifacts.filter(a=>a.name===installedArtifactName(lane,suite)); assert.equal(matching.length,1);
	const a=api("artifacts/"+matching[0].id); assert.equal(a.id,matching[0].id); checkInstalledSuiteOrigin(lane,suite,run,job,a);
	const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	assert.ok(events.some(s=>s.startsWith("Lean (version 4.32.2,") && s.includes("commit f3b06c705e6c85f5314019d5d3baab0fec5b580c")));
	if(lane.expectedUploads)
	{
		assert.equal(job.runner_group_name,"GitHub Actions");
		assert.deepEqual([a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[run.head_branch,run.repository.id,run.repository.id]);
		checkUploadEvent(events,a);
	}
	for(const marker of lane.requiredEvents??[])assert.deepEqual(events.filter(e=>e===marker),[marker]);
	return {run,job,a,log,events};
}

/**
 * Assert the original selection on each pass before running the host-specific
 * checks against the caller sources and tools. Writes nothing on rejection.
 *
 * @param lane - Immutable hosted job and selected host.
 * @param args - Checkout, suite, fresh output file and optional previous ZIP.
 * @param checkBuild - Validate original package and installed execution data.
 * @param inspect - Map verified callers to named public positions.
 */
export async function replayInstalledSuite(lane,args,checkBuild,inspect)
{
	const [checkout,suite,out,saved,...extra]=args;assert.ok(suite && (suite===lane.only || ["callables","compounds","structured-callables"].some(s=>suite===lane.host+"-"+s)) && out && !extra.length);
	const cwd=await realpath(checkout),output=resolve(out),previous=saved && await realpath(saved),git=(...xs)=>execFileSync("git",xs,{cwd});
	const product=lane.artifactProduct??corpusCandidate,verifierRoot=fileURLToPath(new URL("../../",import.meta.url));
	process.chdir(lane.verifierInputs&&!lane.expectedUploads ? verifierRoot : cwd);
	const clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	assert.equal(git("rev-parse","HEAD").toString().trim(),product); clean();
	for(const p of lane.verifierInputs??[])
	{
		const original=git("show",product+":"+p);assert.deepEqual(await readFile(join(verifierRoot,p)),original,p);
		if(lane.expectedUploads)assert.deepEqual(await readFile(join(cwd,p)),original,p);
	}
	const {run,job,a,log,events}=installedSuiteUpload(lane,suite);
	await withBoundedCandidateArchive(a,previous,lane.maxMiB,async root=>{
		const raw=await readFile(join(root,"comparison.json")),c=JSON.parse(raw),first=join(root,"first");
		const label=suite+" checked: ";assert.deepEqual(events.filter(e=>e.startsWith(label)),[label+sha256(raw)]);
		assert.deepEqual(Object.keys(c).sort(),["candidate","rows","suite","test","verifier"]);
		assert.deepEqual([c.candidate,c.verifier,c.suite,c.test],[product,lane.verifier,suite,sha256(git("show",product+":tests/"+suite+".test.mjs"))]);
		const originals={}; for(const pass of ["first","second"])
		{
			const dir=join(root,pass);assert.deepEqual(await checkBuild(dir,suite,pass==="second" ? first : null),c.rows);
			originals[pass]={report: sha256(await readFile(join(dir,"report.json"))),tap: sha256(await readFile(join(dir,"run.tap")))};
		}
		const selection=await inspect({cwd,git,suite,first,second: join(root,"second"),rows: c.rows,events});
		clean(); const compact=canonicalJson({
			schemaVersion: 1
			, scope: lane.scope??"installed-native-"+lane.host+"-corpus"
			, candidate: product
			, verifier: lane.verifier
			, run: lane.run
			, job: lane.job
			, suite
			, originals
			, rows: c.rows
			, ...selection
			, test: c.test
			, comparison: sha256(raw)
			, log: sha256(log)
			, hosted: {upload: a.id,digest: a.digest,bytes: a.size_in_bytes,attempt: run.run_attempt,conclusion: job.conclusion}
		});
		await writeFile(output,compact,{flag: "wx"});console.log(suite+" archive: "+sha256(compact));
	});
}
