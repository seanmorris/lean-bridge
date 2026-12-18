/** @file Authenticate exact hosted candidate archives and replay their lane contracts. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {mkdir, readFile, realpath, rm, writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {join, resolve} from "node:path";
import {promisify} from "node:util";
import {canonicalJson, sha256} from "../../src/capsule/node.mjs";
import {extractCallbackSubtypeHostedArtifact, inspectCallbackSubtypeHostedArtifact} from "../../tests/helpers/callback-subtype-hosted-archive.mjs";
import {checkNpmCandidateConsumer} from "../../tests/helpers/npm-candidate-consumer.mjs";
import {ownedCheckedRecordHostedLanes} from "../../tests/helpers/owned-checked-record-hosted-contracts.mjs";
import {assertOwnedCheckedRecordHostedSteps, ownedCheckedRecordHostedWorkflowContract} from "../../tests/helpers/owned-checked-record-hosted-evidence.mjs";
import {replayOwnedCheckedRecordHostedOutput} from "../../tests/helpers/owned-checked-record-hosted-output.mjs";
import {assertOwnedCandidateArtifact, assertOwnedCandidateRun, selectOwnedCandidateJob} from "./owned-candidate-origin.mjs";
import { downloadOwnedCandidateZip, verifyManagedCandidateRoutes } from "./owned-candidate-replay.mjs";
import { checkNativePerlCandidateReport } from "./native-perl-candidate.mjs";
import { checkLanguageCandidateReport } from "./language-candidate.mjs";

/**
 * Check one pinned release shard, retaining original bytes; write acceptance only after complete replay.
 *
 * @param profile - Expected candidate lane.
 * @param args - Full candidate SHA, run ID and new output directory.
 * @param options - Optionally retain a separate projection of installed PHP-Wasm shape evidence.
 */
export async function checkOwnedCandidate(profile, args, options = {})
{
	if(options.shapes) assert.equal(profile, "php-wasm");
	const [commit,id,output,...extra] = args;
	assert.ok(/^[a-f0-9]{40}$/u.test(commit ?? "") && /^[1-9]\d*$/u.test(id ?? "")
		&& output && extra.length === 0, "Expected: <full candidate SHA> <Actions run ID> <new output directory>");
	const exec = promisify(execFile), require = createRequire(import.meta.url);
	const api = async (path, maxBuffer = 4 << 20) => (await exec("gh",["api","--hostname","github.com","repos/seanmorris/lean-bridge/actions/"+path],
		{encoding: "buffer", maxBuffer, timeout: 300_000})).stdout;
	const lane = ownedCheckedRecordHostedLanes[profile];
	const runBytes = await api("runs/"+id), run = JSON.parse(runBytes);
	assertOwnedCandidateRun(profile,run,id,commit);
	const [jobs, artifacts] = await Promise.all([
		api("runs/"+id+"/attempts/"+run.run_attempt+"/jobs?per_page=100")
		, api("runs/"+id+"/artifacts?per_page=100")
	]);
	const jobList = JSON.parse(jobs), artifactList = JSON.parse(artifacts);
	assert.equal(artifactList.total_count,artifactList.artifacts.length);
	const only = matches => { assert.equal(matches.length,1,"Expected exactly one matching GitHub record"); return matches[0]; };
	const jobId = selectOwnedCandidateJob(profile,jobList,run);
	const artifactId = only(artifactList.artifacts.filter(a=>a.name===lane.prefix+"-"+commit)).id;
	const [jobBytes,artifactBytes] = await Promise.all([api("jobs/"+jobId),api("artifacts/"+artifactId)]);
	const job = JSON.parse(jobBytes), artifact = JSON.parse(artifactBytes);
	assert.equal(job.id,jobId); assert.equal(artifact.id,artifactId);
	assertOwnedCandidateArtifact(profile,run,job,artifact);
	const destination = resolve(output); await mkdir(destination);
	const root = await realpath(destination);
	const nativePerl = profile === "native" || profile === "perl";
	const multiJob = nativePerl || lane.kind === "language" || (lane.kind === "managed" && profile !== "wit");
	if(multiJob) await writeFile(join(root,"attempt-jobs.json"),jobs,{flag: "wx"});
	const selected = {};
	for(const [name,bytes] of [["run",runBytes],["job",jobBytes],["artifact",artifactBytes]])
	{
		selected[name+"-json"] = join(root,name+".json");
		await writeFile(selected[name+"-json"],bytes,{flag: "wx"});
	}
	selected["artifact-zip"] = join(root,"artifact.zip");
	await downloadOwnedCandidateZip(artifact,selected["artifact-zip"]);
	const contract = ownedCheckedRecordHostedWorkflowContract(lane,run);
	// Job selection proved the selected job passed, even if its sibling failed.
	if(multiJob) contract.conclusions = {run: run.conclusion, job: "success"};
	const hosted = await inspectCallbackSubtypeHostedArtifact(selected,contract);
	assert.equal(hosted.revision,commit); assertOwnedCheckedRecordHostedSteps(lane,jobBytes);
	const extracted = await extractCallbackSubtypeHostedArtifact(selected["artifact-zip"]);
	try
	{
		const packageRoot = join(extracted.root,lane.packaging);
		if(profile === "javascript")
		{
			const report = JSON.parse(await readFile(join(packageRoot,lane.report)));
			assert.equal(report.schemaVersion,2,"Require the two independent author builds");
		}
		const producer = await replayOwnedCheckedRecordHostedOutput(profile,extracted.root,commit);
		if(lane.kind === "managed") await verifyManagedCandidateRoutes(profile,packageRoot,lane.report,producer.routes);
		if(nativePerl) checkNativePerlCandidateReport(profile,JSON.parse(await readFile(join(packageRoot,lane.report))),producer.routes);
		if(lane.kind === "language") checkLanguageCandidateReport(profile,JSON.parse(await readFile(join(packageRoot,lane.report))),producer.routes);
		const scope = profile === "javascript" ? "npm" : profile;
		const receipt = {
			schemaVersion: 1, scope: scope + "-owned-checked-records"
			, candidate: commit, hosted: hosted.hostedRun, producer
		};
		if(multiJob) receipt.attemptJobsSha256 = sha256(jobs);
		if(profile === "javascript")
		{
			receipt.consumers = [];
			for(const row of producer.routes)
				receipt.consumers.push(await checkNpmCandidateConsumer(join(packageRoot,"evidence",row.route,"handoff"),row));
			receipt.node = process.version;
			receipt.typescript = require("typescript/package.json").version;
		}
		if(options.shapes)
		{
			const {deriveOwnedPhpWasmShapes} = await import("./candidate-owned-php-wasm-shapes.mjs");
			const original = new Map();
			for(const caller of ["php-wasm","result-only-php-wasm","php-wasm-contexts"])
			{
				const path = "tests/fixtures/structured-types/owned-checked-record-"+caller+".php";
				original.set(path,(await exec("git",["show",commit+":"+path],{encoding: "buffer"})).stdout);
			}
			const extra = deriveOwnedPhpWasmShapes(receipt,await readFile(join(packageRoot,lane.report)),path=>original.get(path));
			const {deriveOwnedPhpWasmProof} = await import("./candidate-owned-php-wasm-proof.mjs");
			const lean = (await exec("git",["show",commit+":tests/fixtures/onboarding/owned-checked-records/OwnedCheckedRecords.lean"],{encoding: "buffer"})).stdout;
			const proof = await deriveOwnedPhpWasmProof(receipt,extra,lean,p=>readFile(join(packageRoot,p)),
				original.get("tests/fixtures/structured-types/owned-checked-record-php-wasm.php"));
			await writeFile(join(root,"owned-proof.json"),canonicalJson(proof),{flag: "wx"});
			await writeFile(join(root,"owned-shapes.json"),canonicalJson(extra),{flag: "wx"});
		}
		await writeFile(join(root,"acceptance.json"),canonicalJson(receipt),{flag: "wx"});
		console.log("Passed: "+producer.routes.length+" "+receipt.scope+" routes. "+join(root,"acceptance.json"));
	}
	finally
	{
		await rm(extracted.root,{recursive: true,force: true});
	}
}
