/** @file Controls for the original installed record callers; historical inputs do not qualify candidate rows. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import test from "node:test";
import { collectionHosts,installedCollectionCalls } from "../../scripts/lib/candidate-installed-collections.mjs";
import { installedFieldWitness } from "../../scripts/lib/candidate-installed-fields-replay.mjs";
import { checkInstalledFieldsOrigin,installedFieldsOrigin as lane } from "../../scripts/lib/candidate-installed-fields-origin.mjs";
import { stageObservedPackageTest } from "../../scripts/lib/candidate-handoff-observer.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";

const original=p=>execFileSync("git",["show",corpusCandidate+":"+p]);
test("the hosted sparse verifier contains every tracked static import of the installed-field producer",async()=>{
	const workflow=await readFile(".github/workflows/candidate-installed-fields.yml","utf8");
	const roots=workflow.match(/path: verifier[\s\S]*?sparse-checkout: \|\n((?: {12}[^\n]+\n)+)/u)[1].trim().split(/\s+/u);
	const {relative,dirname}=await import("node:path"),seen=new Set();
	/**
	 * Follow repo-relative modules from the producer into its fixture helpers.
	 *
	 * @param file - Repository-relative module name.
	 */
	async function walk(file)
	{
		if(seen.has(file)) return;seen.add(file);assert.ok(roots.some(p=>file.startsWith(p+"/")),file);
		const code=await readFile(file,"utf8");
		for(const m of code.matchAll(/(?:^import[^;\n]*?from |^export[^;\n]*?from |import\()["'](\.[^"']+\.mjs)["']/gmu))
			await walk(relative(".",resolve(dirname(file),m[1])));
	}
	await walk("scripts/run-candidate-c-family-corpus.mjs");assert.ok(seen.has("tests/fixtures/type-corpus/cases.mjs"));
});
for(const host of Object.keys(collectionHosts)) test(host+" requires the original public record caller and the relocated release",()=>{
	const client=original("tests/fixtures/collection-consumers/"+({python: "python.py",ruby: "ruby.rb",dotnet: "dotnet.cs",rust: "rust.rs"})[host]);
	assert.equal(installedFieldWitness(host,client),collectionHosts[host][3]);assert.throws(()=>installedFieldWitness(host,client.subarray(0,120)));
	const {executions}=JSON.parse(original("docs/evidence/"+host+"-collections-20260922.json"));assert.equal(executions.length,2);
	for(const row of executions)
	{
		const result=installedCollectionCalls(row,host);assert.equal(result.length,host==="python" ? 3 : 1);
		const bad=structuredClone(row);bad.sourceRemovedBeforeInstallation=false;assert.throws(()=>installedCollectionCalls(bad,host));
		const caller=structuredClone(row);
		if(host==="dotnet") caller.publicCallerSha256="";
		else if(host==="rust") caller.publicTypes.consumerSha256="";
		else if(host==="ruby") caller.consumerSha256="";
		else caller.installations[0].sourceHashes["python.py"]="";
		assert.throws(()=>installedCollectionCalls(caller,host));
		const offline=structuredClone(row);(host==="python" ? offline.installations[1] : offline).offlineInstall=false;assert.throws(()=>installedCollectionCalls(offline,host));
		if(host==="python")
		{const wrong=structuredClone(row);wrong.installations[2]=wrong.installations[1];assert.throws(()=>installedCollectionCalls(wrong,host));}
	}
});
test("a successful matrix sibling, setup-only run, rerun or expired archive cannot qualify Ruby",()=>{
	const host="ruby",v=lane.verifier,id=lane.run,repo={full_name: "seanmorris/lean-bridge"};
	const run={id,run_attempt: 1,repository: repo,head_repository: repo,event: "create",path: ".github/workflows/candidate-installed-fields.yml",status: "in_progress",head_branch: "ci/vo1224-installed-fields/"+v,head_sha: v};
	const steps=["Check out the verifier","Check out the immutable candidate","Install pinned Lean and native tooling","Select MRI Ruby 3.3.12","Build twice and run installed record callers","Retain installed record archives and observations"].map(name=>({name,status: "completed",conclusion: "success"}));
	const job={id: lane.jobs.ruby,run_id: id,run_attempt: 1,head_sha: v,name: "Installed ruby record fields",status: "completed",conclusion: "success",labels: ["ubuntu-24.04"],started_at: "2026-12-08T12:00:00Z",completed_at: "2026-12-08T14:30:00Z",steps};
	const a={id: 10,digest: "sha256:"+"a".repeat(64),size_in_bytes: 700,created_at: "2026-12-08T14:20:00Z",expired: false,name: "candidate-ruby-collections-"+corpusCandidate+"-"+v,workflow_run: {id,head_sha: v}};
	checkInstalledFieldsOrigin(host,run,job,a);checkInstalledFieldsOrigin(host,{...run,status: "completed",conclusion: "failure"},job,a);
	for(const j of [{...job,id: lane.jobs.rust},{...job,run_attempt: 2},{...job,steps: steps.filter(s=>!s.name.startsWith("Build twice"))},{...job,conclusion: "failure"}])
		assert.throws(()=>checkInstalledFieldsOrigin(host,run,j,a));
	for(const bad of [{...a,expired: true},{...a,created_at: "2026-12-08T14:31:00Z"},{...a,workflow_run: {id,head_sha: corpusCandidate}}])
		assert.throws(()=>checkInstalledFieldsOrigin(host,run,job,bad));
});
test("staging observes exactly four reviewed copied-record tests without altering the candidate programs",async t=>{
	for(const host of Object.keys(collectionHosts))
	{
		const tmp=await mkdtemp(join(tmpdir(),"lb-record-staging-"));t.after(()=>rm(tmp,{recursive: true,force: true}));
		const name=host+"-collections.test.mjs",staged=await stageObservedPackageTest(resolve("."),name,tmp,join(tmp,"evidence"));
		assert.deepEqual(await readFile(staged),original("tests/"+name));
	}
	for(const name of ["php-collections.test.mjs","some-collections.test.mjs","python-collections-extra.test.mjs"])
		await assert.rejects(stageObservedPackageTest(".",name,"missing","missing"));
});
