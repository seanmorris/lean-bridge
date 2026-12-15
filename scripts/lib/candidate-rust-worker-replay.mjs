/** @file Recreate all six Cargo handoffs from original uploads and check both installed trials. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {assertTrialNames,readTrialJson,restoreTrialHandoff} from "./candidate-trial-handoff.mjs";
import {rustWorkerHandoffs} from "./candidate-rust-worker-handoffs.mjs";
import {rustWorkerClientHash,rustWorkerInputs,rustWorkerRoutes,rustWorkerTrial} from "./candidate-rust-worker-trials.mjs";
import {runRustWorkerClient} from "./candidate-rust-worker-client.mjs";
import {checkRustWorkerBuilds} from "./repaired-rust-worker-builds.mjs";

export const rustWorkerVerifier="1aa38930582bf601e729ee607f8c188132b010fa";
export const rustWorkerSpec={
	group: "Rust"
	, verifier: rustWorkerVerifier
	, workflow: "candidate-rust-workers.yml"
	, tag: "ci/vo1224-rust-workers/"
	, title: "Rebuild worker crates twice and relocate downstream Cargo clients"
	, start: "clean build and installed candidate callers"
	, finish: "Verified both independent Rust worker builds: "
	, steps: ["Check out the verifier","Check out the immutable Rust producer","Verify inputs and install the pinned Lean and Rust compilers","Fetch the locked third-party Cargo graph","Exercise both independent crate builds and their relocated clients","Retain original crates, receipts and independent consumer observations"]
	, uploads: {crates: ["rust-worker-crates-"+corpusCandidate+"-",112]}
};
const hash=v=>sha256(canonicalJson(v));
/**
 * Validate original bytes and both hosted installations. Optionally run two additional local builds.
 *
 * @param root - Extracted, authenticated upload from the immutable producer.
 * @param origin - Independently verified workflow, attempts, log and upload metadata.
 * @param read - Git blob reader for the immutable candidate and verifier revisions.
 * @param env - Optional local Cargo 1.90 environment with a prepared offline third-party cache.
 * @param options - Product and verifier revisions for a repaired Rust worker replay.
 */
export async function replayRustWorkerArchive(root,origin,read,env,options={})
{
	await assertTrialNames(root,["first","second","comparison.json","crates"]);const c=await readTrialJson(join(root,"comparison.json"));
	const repair=Boolean(options.product),product=options.product??corpusCandidate,verifier=options.verifier??rustWorkerVerifier;
	if(repair)assert.ok(env,"Fresh Cargo compilation is required for the repaired product");
	const inputs=await rustWorkerInputs(p=>read(product,p),repair);
	assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.scope,c.inputs,c.client,c.builds,hash(c)],[1,product,verifier,repair?"repaired-installed-rust-worker-crates":"installed-rust-worker-crates",inputs,rustWorkerClientHash,origin.builds,origin.comparison]);
	assert.deepEqual(Object.keys(c.tools).sort(),["cargo","rustc"]);
	for(const [k,v] of Object.entries(c.tools))
	{assert.ok(v.version.startsWith(k+" 1.90.0 "));assert.match(v.sha256,/^[a-f0-9]{64}$/u);}
	const main=await read(verifier,"tests/fixtures/candidate-rust-workers/main.rs");assert.equal(sha256(main),rustWorkerClientHash);
	const source={main,domain: await read(product,"tests/fixtures/rust-host-members/archives.rs")};
	const tmp=await mkdtemp(join(tmpdir(),"replay-rust-worker-")),inventory={},passes=[];
	let semantic;const local={};
	try
	{
		for(const [i,pass] of ["first","second"].entries())
		{
			const dir=join(root,pass),dest=join(tmp,pass);await mkdir(dest);
			await assertTrialNames(dir,["run.tap","trial.json",...rustWorkerRoutes.flatMap(r=>[r+"-receipt.json",r+"-receipt.sha256"])]);
			for(const r of rustWorkerRoutes)await restoreTrialHandoff("crate",join(root,"crates"),dir,r,join(dest,r),inventory);
			const trial=await readTrialJson(join(dir,"trial.json")),tap=await readFile(join(dir,"run.tap"));
			assert.deepEqual(trial.releases,await rustWorkerHandoffs(dest));
			const result=rustWorkerTrial(trial,tap,inputs);assert.equal(hash(result),origin.builds[i]);
			if(i)assert.deepEqual(result,semantic);else semantic=result;
			const binaries=Object.fromEntries(Object.entries(trial.clients).map(([r,v])=>[r,v.binary]));
			const terminal=tap.toString("utf8");assert.deepEqual(Buffer.from(terminal),tap);
			passes.push({trial: hash(trial),semantic: hash(result),tap: sha256(tap),terminal,binaries});
			if(env&&i===1)for(const route of ["ordinary","reviewed"])
			{
				local[route]=await runRustWorkerClient([route,"peer"].map(r=>({dir: join(dest,r),release: trial.releases[r]})),source,env);
				assert.deepEqual(local[route].evidence,result.observations[route]);
			}
		}
		assert.equal(Object.keys(inventory).length,4);assert.deepEqual(inventory,c.crates);
		await assertTrialNames(join(root,"crates"),Object.keys(inventory));
		if(repair)
		{
			checkRustWorkerBuilds(c.captures,semantic.releases);
			assert.deepEqual(Object.fromEntries(c.captures.map(c=>[c.pass,hash(c.builds)])),origin.captures);
		}
		return {schemaVersion: 1,scope: repair?"reinstalled-repaired-rust-workers":"replayed-installed-rust-workers",candidate: product,verifier,client: sha256(main),inputs,tools: c.tools,semantic,passes,crates: inventory,comparison: hash(c),...env?{extraConsumers: local}:{},...repair?{captures: c.captures}:{}};
	}finally
	{await rm(tmp,{recursive: true,force: true});}
}
