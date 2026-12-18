/** @file Authenticate every repaired Gauge/Inspector compiler capture and exact archive before independent stock replay. */
import assert from "node:assert/strict";
import {cp,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {pairRoutes} from "./lib/candidate-rust-pair-archives.mjs";
import {repairedRustPairInputs,checkRustPairCapture,checkRustPairRefusal} from "./lib/repaired-rust-pair.mjs";
import {repairedRustPairProducer as p,rustPairOpenedPins,repairedRustPairProvenance} from "./lib/rust-pair-installed-keys.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson as read} from "./lib/candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./lib/candidate-direct-fin-host-replay.mjs";
import {openStockRustPair} from "./lib/stock-rust-pair.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout),out=resolve(destination);assert.equal(cwd,await realpath(process.cwd()));const inputs=await repairedRustPairInputs(cwd),hash=v=>sha256(canonicalJson(v)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});const spec={verifier: p.verifier,groups: pairRoutes,workflow: "repaired-rust-pair.yml",tag: "ci/vo1224-repaired-rust-pair/",title: "Build Gauge and Inspector releases twice with compiler captures",start: "clean native Rust Pair compiler build",finish: "Verified native Rust Pair compiler builds: ",steps: ["Check out the verifier","Check out the immutable candidate","Verify immutable Rust record sources and prepare pinned compilers","Retain the locked synchronous Cargo dependency closure","Capture both cold Rust record builds for each author route",...pairRoutes.map(r=>"Retain "+r+" Rust record archives and both compiler captures")],uploads: Object.fromEntries(pairRoutes.map(r=>[r,["rust-pair-builds-"+r+"-"+product+"-",192]]))},origin=fetchCandidateTrialOrigin(spec,{run: p.run,job: p.job}),uploads=Object.fromEntries(Object.entries(origin.uploads).map(([k,a])=>[k,{id: a.id,bytes: a.size_in_bytes,digest: a.digest}]));await mkdir(out);const roots=new Set(),groups={};let registry;
for(const route of pairRoutes)
{
	await withBoundedCandidateArchive(origin.uploads[route],null,192,async root=>{
		await assertTrialNames(root,["first","second","group.json","handoff","registry",...route==="reviewed"?["refusal.json"]:[]]);await assertTrialNames(join(root,"registry"),["dependencies.json","rust-dependencies.tar.gz"]);const dependencies=await read(join(root,"registry/dependencies.json"));assert.equal(hash(dependencies),"afe1c797be9c88992f01504abc61824dbbbfd37cfb1a3d367411df0d4b45279c");assert.equal(sha256(await readFile(join(root,"registry",dependencies.archive))),dependencies.sha256);if(registry)assert.deepEqual(dependencies,registry);else
		{registry=dependencies;await cp(join(root,"registry"),join(out,"registry"),{recursive: true,errorOnExist: true,force: false});}
		const handoff=join(root,"handoff"),{receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))]);const trials=[];for(const pass of ["first","second"])
		{
			const dir=join(root,pass);await assertTrialNames(dir,["capture.json","data.json"]);const data=await read(join(dir,"data.json")),capture=await read(join(dir,"capture.json"));assert.deepEqual([capture.route,capture.pass],[route,pass]);assert.deepEqual(data.receipt,receipt);checkRustPairCapture(capture,data,roots);trials.push({capture,data});
		}assert.deepEqual(trials[0].data,trials[1].data);const data=trials[0].data,opened=await openStockRustPair(handoff,data,route);assert.equal(hash(opened),rustPairOpenedPins[route]);let refusal;if(route==="reviewed")
		{refusal=await read(join(root,"refusal.json"));checkRustPairRefusal(refusal,roots);}
		const group=await read(join(root,"group.json"));assert.deepEqual(group,{product,verifier: p.verifier,route,sources: inputs.sources,registry: hash(registry),trials: trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data)})),...refusal?{refusal: hash(refusal)}:{}});assert.deepEqual(group.trials.map(t=>t.semantic),origin.builds[route]);groups[route]=hash(group);const dest=join(out,route);await mkdir(dest);await cp(handoff,join(dest,"handoff"),{recursive: true,errorOnExist: true,force: false});await save(join(dest,"data.json"),data);await save(join(dest,"record.json"),{data,opened,group,trials,...refusal?{refusal}:{}});console.log("Authenticated repaired Rust Pair "+route+" with both real compiler captures.");
	});
}
assert.equal(roots.size,14);assert.equal(hash(groups),origin.comparison);const provenance={kind: "authenticated-repaired-producer",hosted: {run: p.run,job: p.job,attempt: 1},log: origin.log,comparison: origin.comparison,uploads};assert.deepEqual(provenance,repairedRustPairProvenance);await writeFile(join(out,"consumer.rs"),inputs.client,{flag: "wx"});await save(join(out,"origin.json"),{schemaVersion: 1,product,verifier: p.verifier,sources: inputs.sources,registry,provenance,groups});console.log("Authenticated all six repaired Rust record builds and actual reordered-review refusal "+hash(groups));
