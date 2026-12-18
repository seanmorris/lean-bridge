/** @file Authenticate and replay the exact handoffs from a nominal-Subtype job. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir,readFile,realpath,rm,statfs,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { nativeArtifactPaths } from "../src/build/native-artifacts.mjs";
import { inspectCallbackSubtypeHostedArtifact,extractCallbackSubtypeHostedArtifact } from "../tests/helpers/callback-subtype-hosted-archive.mjs";
import { checkNominalPrimitiveSubtypeNpmCiRecords } from "../tests/helpers/nominal-primitive-subtype-npm-ci-report.mjs";
import { checkNominalPrimitiveSubtypeBrowserCiRecords } from "../tests/helpers/nominal-primitive-subtype-browser-ci-report.mjs";
import { checkNominalPrimitiveSubtypePythonCiRecords } from "../tests/helpers/nominal-primitive-subtype-python-ci-report.mjs";
import { checkNominalPrimitiveSubtypeNativeCiRecords } from "../tests/helpers/nominal-primitive-subtype-native-ci-report.mjs";
import { replayNominalJvmCandidate } from "./lib/nominal-jvm-candidate.mjs";
import { downloadOwnedCandidateZip } from "./lib/owned-candidate-replay.mjs";

const args = process.argv.slice(2), lane = args[0]?.startsWith("--") ? args.shift().slice(2) : "npm";
assert.ok(["npm","browser","python","native","jvm"].includes(lane),"Unknown nominal-Subtype lane");
const browser = lane==="browser", python = lane==="python", native = lane==="native", jvm = lane==="jvm", usesLibc = python || native || jvm;
const [candidate,id,output,...extra] = args;
assert.match(candidate,/^[0-9a-f]{40}$/u);
assert.match(id,/^[1-9]\d*$/u);
assert.ok(output && !extra.length,"Expected: [--npm|--browser|--python|--native|--jvm] <full candidate SHA> <run ID> <new evidence directory>");
const repo = "seanmorris/lean-bridge", prefix = "nominal-primitive-subtype-"+lane;
const api = path=>execFileSync("gh",["api","--hostname","github.com","repos/"+repo+"/actions/"+path],{maxBuffer: 16<<20,timeout: 90_000});
const runBytes = api("runs/"+id), run = JSON.parse(runBytes);
assert.equal(String(run.id),id);
assert.equal(run.event,"workflow_dispatch");
assert.equal(run.conclusion,"success");
assert.equal(run.repository.full_name,repo);
assert.equal(run.head_repository.full_name,repo);
assert.equal(run.path,".github/workflows/"+prefix+".yml");
assert.equal(run.head_sha,candidate);
const jobs = JSON.parse(api("runs/"+id+"/attempts/"+run.run_attempt+"/jobs?per_page=100"));
const uploads = JSON.parse(api("runs/"+id+"/artifacts?per_page=100"));
assert.equal(jobs.total_count,1); assert.equal(jobs.jobs.length,1);
assert.equal(uploads.total_count,1); assert.equal(uploads.artifacts.length,1);
const jobBytes = api("jobs/"+jobs.jobs[0].id), job = JSON.parse(jobBytes);
const artifactBytes = api("artifacts/"+uploads.artifacts[0].id), artifact = JSON.parse(artifactBytes);
const names = {
	python: "Four primitive-base nominal selections on both Python floors"
	, native: "Four primitive-base nominal selections in C and C++"
	, jvm: "Four primitive-base nominal selections in Java and Kotlin"
};
const jobName = names[lane] ?? "Four primitive-base nominal Subtype selections in "+(browser ? "Node and three browsers" : "npm");
assert.equal(job.id,jobs.jobs[0].id); assert.equal(job.run_attempt,run.run_attempt);
assert.equal(job.run_id,run.id); assert.equal(job.head_sha,candidate);
assert.equal(job.name,jobName); assert.equal(job.conclusion,"success");
const acceptance = usesLibc ? names[lane].replace("Four primitive-base nominal selections","Require both source routes and API modes")
	: "Require both source routes and both primitive-base nominal API modes";
const setup = python ? ["Select Python 3.11","Select Python 3.12"] : jvm ? ["Select Java 22","Install the checksummed Kotlin 2.2.0 compiler"] : [];
for(const name of [acceptance,"Preserve original and partial installed records",...setup])
	assert.deepEqual(job.steps.filter(s=>s.name===name).map(s=>s.conclusion),["success"]);
assert.equal(artifact.id,uploads.artifacts[0].id);
assert.equal(artifact.name,prefix+"-"+candidate);
assert.equal(artifact.expired,false);
assert.equal(artifact.workflow_run.id,run.id);
assert.equal(artifact.workflow_run.head_sha,candidate);
assert.ok(artifact.size_in_bytes>0 && artifact.size_in_bytes<=(native ? 512 : usesLibc ? 256 : 16)*1024**2);
assert.ok(Date.parse(job.started_at)<=Date.parse(artifact.created_at) && Date.parse(artifact.created_at)<=Date.parse(job.completed_at));
const log = api("jobs/"+job.id+"/logs").toString();
const versions = log.matchAll(usesLibc ? /^\S+ Processing triggers for libc-bin \((2\.\d+)-/gmu : /^\S+ node: (v22\.\d+\.\d+)\s*$/gmu);
const observed = [...new Set(Array.from(versions,v=>v[1]))];
assert.equal(observed.length,1,"Expected one runtime version from the hosted runner log");
const runtime = {[usesLibc ? "glibc" : "node"]: observed[0],platform: "linux",arch: "x64"};
await mkdir(output);
const root = await realpath(output), selected = {"artifact-zip": join(root,"artifact.zip")};
for(const [key,bytes] of [["run",runBytes],["job",jobBytes],["artifact",artifactBytes]])
{
	selected[key+"-json"] = join(root,key+".json");
	await writeFile(selected[key+"-json"],bytes,{flag: "wx"});
}
const space = await statfs(root);
assert.ok(space.bavail*space.bsize>artifact.size_in_bytes + 128*1024**2,"Not enough free space for original ZIP");
await downloadOwnedCandidateZip(artifact,selected["artifact-zip"]);
const {hostedRun} = await inspectCallbackSubtypeHostedArtifact(selected,{workflow: run.path,jobName,artifactPrefix: prefix});
if(usesLibc)
{
	const listing = execFileSync("/usr/bin/unzip",["-Z","-t",selected["artifact-zip"]],{encoding: "utf8",env: {...process.env,LC_ALL: "C"}});
	const bytes = Number(listing.match(/(\d+) bytes uncompressed/u)?.[1]), scratch = await statfs(tmpdir());
	assert.ok(bytes>0 && bytes<=1024**3 && scratch.bavail*scratch.bsize>bytes+128*1024**2,"Not enough bounded extraction space; set TMPDIR");
}
const extracted = await extractCallbackSubtypeHostedArtifact(selected["artifact-zip"]);
try
{
	const routes = [];
	for(const route of ["ordinary","reviewed"]) for(const mode of ["full","result-only"])
	{
		const folder = join(extracted.root,prefix+"-ci",route+"-"+mode);
		const directory = join(folder,"records",route,mode), tap = join(folder,"run.tap");
		const read = path=>readFile(join(directory,path)), tapBytes = await readFile(tap);
		const selection = {route,mode,producer: candidate,directory,tap};
		const inputs = {read,runtime,tap: tapBytes.toString()};
		const additional = {}, receiptName = usesLibc ? "package-set-receipt.json" : "component-package-receipt.json";
		if(jvm)
		{
			routes.push(await replayNominalJvmCandidate(selection,inputs,log));
			continue;
		}
		let checked;
		if(python) checked = await checkNominalPrimitiveSubtypePythonCiRecords({...selection,glibc: "2.38"},inputs);
		else if(native) checked = await checkNominalPrimitiveSubtypeNativeCiRecords({...selection,glibc: "2.38"},inputs);
		else if(browser)
		{
			const runtimeFile = join(folder,"runtime-before.json"), before = await readFile(runtimeFile);
			assert.deepEqual(before,await readFile(join(folder,"runtime-after.json")));
			assert.deepEqual(JSON.parse(before),runtime);
			checked = await checkNominalPrimitiveSubtypeBrowserCiRecords({...selection,runtime: runtimeFile},
				{...inputs,paths: await nativeArtifactPaths(directory)});
			const handoff = JSON.parse(await read("handoff/component-package-receipt.json"));
			additional.archiveSha256 = {component: handoff.package.sha256,runtime: handoff.runtime.sha256};
		}
		else checked = await checkNominalPrimitiveSubtypeNpmCiRecords(selection,inputs);
		assert.equal(await readFile(join(folder,"verification.json"),"utf8"),canonicalJson(checked));
		routes.push({...checked,...additional,tapSha256: sha256(tapBytes),receiptSha256: sha256(await read("handoff/"+receiptName))});
	}
	const receipt = {schemaVersion: 1,scope: prefix,candidate,hosted: hostedRun,routes};
	const raw = canonicalJson(receipt);
	await writeFile(join(root,"acceptance.json"),raw,{flag: "wx"});
	console.log("Verified four "+prefix+" routes; receipt SHA-256 "+sha256(raw));
}
finally
{
	await rm(extracted.root,{recursive: true,force: true});
}
