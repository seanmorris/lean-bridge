/** @file Controls for the original installed record callers; historical inputs do not qualify candidate rows. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import test from "node:test";
import {parse} from "espree";
import { collectionHosts,installedCollectionCalls } from "../../scripts/lib/candidate-installed-collections.mjs";
import { addInstalledFieldCells } from "../../scripts/lib/candidate-installed-fields-cells.mjs";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { primitiveFields } from "./record-fixture.mjs";
import { installedFieldWitness,checkInstalledPythonFeed } from "../../scripts/lib/candidate-installed-fields-replay.mjs";
import { checkInstalledFieldsOrigin,installedFieldLane,successorInstalledFieldLane } from "../../scripts/lib/candidate-installed-fields-origin.mjs";
import {checkInstalledSuiteOrigin,installedArtifactName} from "../../scripts/lib/candidate-installed-origin.mjs";
import { stageObservedPackageTest } from "../../scripts/lib/candidate-handoff-observer.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";

const original=p=>execFileSync("git",["show",corpusCandidate+":"+p]);
test("the Python recovery selects one host and stages both candidate-pinned offline wheels before building",async()=>{
	const workflow=await readFile(".github/workflows/candidate-installed-fields.yml","utf8");
	assert.ok(workflow.includes("github.event.ref == format('ci/vo1224-installed-python-fields/{0}', github.sha)"));
	assert.ok(workflow.includes("startsWith(github.event.ref, 'ci/vo1224-installed-python-fields/') && '[\"python\"]'"));
	const setup=workflow.split("      - name: Stage and verify the two offline Python backport wheels\n")[1]?.split("      - name: Build twice and run installed record callers\n");
	assert.equal(setup?.length,2);const [body]=setup;assert.match(body,/if: matrix\.host == 'python'/u);
	const {pythonTypingWheels}=await import("./python-wheel-install.mjs");
	assert.deepEqual(body.match(/for version in (.*?)\s*; do/u)[1].split(" "),Object.keys(pythonTypingWheels));
	assert.ok(body.includes('--no-deps --dest "build/python-typing-wheels/$version" "typing_extensions==$version"'));
	assert.ok(body.includes("Object.entries(pythonTypingWheels)") && body.includes("assert.equal(sha256(readFileSync("));
});
test("successor collection tags select exactly one named host, without changing the historical matrix",async()=>{
	const w=await readFile(".github/workflows/candidate-installed-fields.yml","utf8");
	const tags=[...w.matchAll(/github\.event\.ref == format\('ci\/vo1224-unified-collections-([a-z]+)\/\{0\}', github\.sha\)/gu)].map(m=>m[1]);
	assert.deepEqual(tags.sort(),Object.keys(collectionHosts).sort());
	for(const host of tags)assert.ok(w.includes("startsWith(github.event.ref, 'ci/vo1224-unified-collections-"+host+"/') && '[\""+host+"\"]'"));
	assert.ok(w.includes("|| '[\"dotnet\",\"rust\",\"ruby\",\"python\"]'"));
});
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
		// PHP-Wasm fixture strings contain imports for a generated client. They are not imports of the producer.
		const nodes=[parse(code,{ecmaVersion: "latest",sourceType: "module"})];
		while(nodes.length)
		{
			const n=nodes.pop();if(!n||typeof n!=="object")continue;
			if(["ImportDeclaration","ExportNamedDeclaration","ExportAllDeclaration","ImportExpression"].includes(n.type))
			{
				const s=n.source?.value;
				if(typeof s==="string"&&s.startsWith(".")&&s.endsWith(".mjs"))await walk(relative(".",resolve(dirname(file),s)));
			}
			nodes.push(...Object.values(n));
		}
	}
	await walk("scripts/run-candidate-c-family-corpus.mjs");assert.ok(seen.has("tests/fixtures/type-corpus/cases.mjs"));
});
test("successor Collections replay refuses another host's tag, an omitted toolchain or a frozen archive",()=>{
	const repo={full_name: "seanmorris/lean-bridge"};
	for(const host of Object.keys(collectionHosts))
	{
		const lane=successorInstalledFieldLane(host,21,22),{verifier: v,only}=lane;
		const run={id: 21,head_sha: v,head_branch: "ci/vo1224-unified-collections-"+host+"/"+v,repository: repo,head_repository: repo,event: "create",path: ".github/workflows/candidate-installed-fields.yml",run_attempt: 1,status: "completed",conclusion: "success"};
		const job={id: 22,head_sha: v,run_id: 21,run_attempt: 1,name: lane.title,labels: ["ubuntu-24.04"],status: "completed",conclusion: "success",started_at: "2026-12-12T01:01Z",completed_at: "2026-12-12T01:03Z",steps: [...lane.setup,lane.execution,lane.uploadStep].map(name=>({name,conclusion: "success"}))};
		const a={id: 23,name: installedArtifactName(lane,only),workflow_run: {id: 21,head_sha: v},expired: false,digest: "sha256:"+sha256("test"),size_in_bytes: 29,created_at: "2026-12-12T01:02Z"};
		checkInstalledSuiteOrigin(lane,only,run,job,a);
		assert.throws(()=>checkInstalledSuiteOrigin(lane,only,{...run,head_branch: "ci/vo1224-installed-fields/"+v},job,a));
		assert.throws(()=>checkInstalledSuiteOrigin(lane,only,run,{...job,steps: job.steps.slice(1)},a));
		assert.throws(()=>checkInstalledSuiteOrigin(lane,only,run,job,{...a,name: a.name.replace(lane.artifactProduct,corpusCandidate)}));
	}
	assert.throws(()=>successorInstalledFieldLane("perl",21,22));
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
		{
			const wrong=structuredClone(row);wrong.installations[2]=wrong.installations[1];assert.throws(()=>installedCollectionCalls(wrong,host));
			row.installations.forEach(checkInstalledPythonFeed);
			for(const edit of [x=>{x[2].installedDependency=x[0].installedDependency;},x=>{x[0].dependency.sha256=x[1].dependency.sha256;},x=>{x[1].resolvedOffline=false;}])
			{const copy=structuredClone(row.installations);edit(copy);assert.throws(()=>copy.forEach(checkInstalledPythonFeed));}
		}
	}
});
test("a successful matrix sibling, setup-only run, rerun or expired archive cannot qualify Ruby",()=>{
	const host="ruby",lane=installedFieldLane(host),v=lane.verifier,id=lane.run,repo={full_name: "seanmorris/lean-bridge"};
	const run={id,run_attempt: 1,repository: repo,head_repository: repo,event: "create",path: ".github/workflows/candidate-installed-fields.yml",status: "in_progress",head_branch: "ci/vo1224-installed-fields/"+v,head_sha: v};
	const steps=["Check out the verifier","Check out the immutable candidate","Install pinned Lean and native tooling","Select MRI Ruby 3.3.12","Build twice and run installed record callers","Retain installed record archives and observations"].map(name=>({name,status: "completed",conclusion: "success"}));
	const job={id: lane.jobs.ruby,run_id: id,run_attempt: 1,head_sha: v,name: "Installed ruby record fields",status: "completed",conclusion: "success",labels: ["ubuntu-24.04"],started_at: "2026-12-08T12:00:00Z",completed_at: "2026-12-08T14:30:00Z",steps};
	const a={id: 10,digest: "sha256:"+"a".repeat(64),size_in_bytes: 700,created_at: "2026-12-08T14:20:00Z",expired: false,name: "candidate-ruby-collections-"+corpusCandidate+"-"+v,workflow_run: {id,head_sha: v}};
	checkInstalledFieldsOrigin(host,run,job,a);checkInstalledFieldsOrigin(host,{...run,status: "completed",conclusion: "failure"},job,a);
	for(const j of [{...job,id: lane.jobs.rust},{...job,run_attempt: 2},{...job,steps: steps.filter(s=>!s.name.startsWith("Build twice"))},{...job,conclusion: "failure"}])
		assert.throws(()=>checkInstalledFieldsOrigin(host,run,j,a));
	for(const bad of [{...a,expired: true},{...a,created_at: "2026-12-08T14:31:00Z"},{...a,workflow_run: {id,head_sha: corpusCandidate}}])
		assert.throws(()=>checkInstalledFieldsOrigin(host,run,job,bad));
	const recovery=installedFieldLane("python");assert.notEqual(recovery.run,id);
	assert.throws(()=>checkInstalledFieldsOrigin("python",run,{...job,id: 147509634200,name: "Installed python record fields"},a));
	assert.throws(()=>installedFieldLane("unknown"));
});
test("field projection counts routes once, preserves pre-qualified fields and rejects a tampered or incomplete receipt",()=>{
	const host="rust",lane=installedFieldLane(host),suite="rust-collections",digest=sha256("test control"),caller=collectionHosts.rust[3];
	const hosted={run: lane.run,job: lane.jobs.rust,attempt: 1,conclusion: "success",upload: 123,digest: "sha256:"+digest,bytes: 900};
	const routes=["ordinary-source","reviewed-ir"].map(path=>({host,path,model: digest,binding: digest,sourceTree: digest,receipt: sha256(path),runtime: digest,inner: digest,facade: digest,fileSet: digest,archive: {path: "archives/collections-api-1.0.0.crate",bytes: 10,sha256: digest},fields: [...Object.values(primitiveFields),"array","record"],calls: [{source: caller,checks: 150000,calls: 3100,rejected: 12,installedReceipt: digest,version: "rustc 1.90.0 (test control)"}]}));
	const r={schemaVersion: 1,scope: "installed-downstream-record-fields",candidate: corpusCandidate,verifier: lane.verifier,host,hosted,test: sha256(original("tests/"+suite+".test.mjs")),caller,routes,log: digest,comparison: digest,originals: {first: {tap: digest,report: digest},second: {tap: digest,report: digest}}};
	const pin={sha256: sha256(canonicalJson(r)),voComment: 1,upload: hosted.upload,digest: hosted.digest},ledger={candidate: corpusCandidate,installedFieldCorpus: {[suite]: pin}};
	const project=record=>{
		const m=new Map();for(const p of ["ordinary-source","reviewed-ir"]) for(const s of ["array","nat","string"]) m.set([host,s,p,"field"].join("/"),{evidence: s==="array" ? "cargo-compounds" : "structured-payload-fields"});
		return addInstalledFieldCells(m,ledger,()=>Buffer.from(canonicalJson(record)));
	};
	assert.equal(project(r),36);
	for(const edit of [bad=>bad.routes.pop(),bad=>{bad.hosted.job=lane.jobs.ruby;},bad=>{bad.routes[1].fields.pop();},bad=>{bad.routes[0].calls=[];}])
	{
		const bad=structuredClone(r);edit(bad);assert.throws(()=>project(bad));pin.sha256=sha256(canonicalJson(bad));assert.throws(()=>project(bad));pin.sha256=sha256(canonicalJson(r));
	}
});
test("staging observes exactly four reviewed copied-record tests without altering the candidate programs",async t=>{
	for(const host of Object.keys(collectionHosts))
	{
		const tmp=await mkdtemp(join(tmpdir(),"lb-record-staging-"));t.after(()=>rm(tmp,{recursive: true,force: true}));
		const name=host+"-collections.test.mjs",staged=await stageObservedPackageTest(resolve("."),name,tmp,join(tmp,"evidence"));
		assert.deepEqual(await readFile(staged),original("tests/"+name));
	}
	for(const name of ["php-wasm-collections.test.mjs","some-collections.test.mjs","python-collections-extra.test.mjs"])
		await assert.rejects(stageObservedPackageTest(".",name,"missing","missing"));
});
