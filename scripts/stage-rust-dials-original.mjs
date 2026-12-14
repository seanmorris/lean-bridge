/** @file Authenticate and reopen both original Rust iterator builds, preserving one exact handoff for independent stock execution. */
import assert from "node:assert/strict";
import {cp,mkdir,mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {dialsInputs,dialsRoutes} from "./lib/candidate-dials.mjs";
import {rustDialsProducer} from "./lib/candidate-rust-dials-archive.mjs";
import {rustDialsOriginal,rustDialsOriginalHash,rustDialsOriginalSpec} from "./lib/rust-dials-original.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson as read} from "./lib/candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./lib/candidate-direct-fin-host-replay.mjs";
import {openStockRustDials} from "./lib/stock-rust-dials.mjs";
const [checkout,route,destination,...extra]=process.argv.slice(2);assert.ok(dialsRoutes.includes(route)&&destination&&!extra.length);const cwd=await realpath(checkout),out=resolve(destination),old=rustDialsOriginal(),hash=v=>sha256(canonicalJson(v));
assert.equal(cwd,await realpath(process.cwd()));const inputs=await dialsInputs(cwd,"cargo"),origin=fetchCandidateTrialOrigin(rustDialsOriginalSpec,{run: rustDialsProducer.run,job: rustDialsProducer.job});assert.equal(hash(inputs.sources),"cda1a24cf4444e5aa8bbff2015b16a2d9d2cb1aa6ee7d956dc46dfe4ff897176");
assert.deepEqual([origin.hosted,origin.log,origin.comparison],[{run: old.hosted.run,job: old.hosted.job,attempt: 1},old.log,old.comparison]);
for(const r of dialsRoutes)
{
	const a=origin.uploads[r];assert.deepEqual({id: a.id,bytes: a.size_in_bytes,digest: a.digest},old.hosted.uploads[r]);
}
await mkdir(out);const record=await withBoundedCandidateArchive(origin.uploads[route],null,192,async root=>{
	await assertTrialNames(root,["first","second","group.json"]);assert.deepEqual(await read(join(root,"group.json")),old.routes[route].group);const pair=[],opened=[];
	for(const [i,pass] of ["first","second"].entries())
	{
		const dir=join(root,pass),handoff=join(dir,"handoff"),reviewed=route==="reviewed-ir";await assertTrialNames(dir,["binding-ir.json","host-export-evidence.json","handoff","trial.json","lean-bridge.exports.json",...reviewed?["dials.binding-ir.json"]:[]]);
		const trial=await read(join(dir,"trial.json"));assert.deepEqual(trial,old.routes[route].trials[i]);assert.equal(hash(trial.semantic),origin.builds[route][i]);
		const {receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))]);assert.equal(hash(receipt),trial.semantic.receipt);
		const data={configuration: await read(join(dir,"lean-bridge.exports.json")),receipt,ir: await read(join(dir,"binding-ir.json")),elaboration: await read(join(dir,"host-export-evidence.json"))};assert.deepEqual([hash(data.ir),hash(data.elaboration)],[trial.semantic.ir,trial.semantic.elaboration]);
		if(reviewed)assert.deepEqual(await read(join(dir,"dials.binding-ir.json")),data.ir);
		const temporary=await mkdtemp(join(tmpdir(),"lb-rust-dials-source-"));try
		{
			const source=join(temporary,"source"),configuration=await inputs.configure(source,route,reviewed?data.ir:undefined),{inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs");assert.deepEqual(configuration,data.configuration);assert.equal((await inspectLeanProject(source)).sourceTreeSha256,trial.semantic.tree);
		}finally
		{await rm(temporary,{recursive: true});}
		const o=await openStockRustDials(handoff,data);assert.deepEqual(o.facts.crates.pair,trial.semantic.packages);assert.deepEqual([o.facts.crates.hashes,o.facts.crates.publicApi],[trial.semantic.install.inner,trial.semantic.install.publicApi]);opened.push(o);pair.push(data);if(i===0)await cp(handoff,join(out,"handoff"),{recursive: true,errorOnExist: true,force: false});
	}
	assert.deepEqual(pair[0],pair[1]);assert.deepEqual(opened[0],opened[1]);return {schemaVersion: 1,product: corpusCandidate,original: rustDialsOriginalHash,route,sources: inputs.sources,origin: {hosted: old.hosted,log: old.log,comparison: old.comparison},originalGroup: old.routes[route],data: pair[0],opened: opened[0]};
});
await writeFile(join(out,"consumer.rs"),inputs.client,{flag: "wx"});await writeFile(join(out,"observations.rs"),inputs.boundary,{flag: "wx"});await writeFile(join(out,"origin.json"),canonicalJson(record),{flag: "wx"});console.log("Authenticated original Rust Dials handoff "+route+" "+hash(record));
