/** @file Authenticate repaired Rust compiler captures and prepare exact crates for a separate offline stock replay. */
import assert from "node:assert/strict";
import {cp,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {rustJournalRoutes as journalRoutes} from "./lib/rust-journal-original.mjs";
import {repairedRustJournalInputs,checkRustJournalCapture} from "./lib/repaired-rust-journal.mjs";
import {repairedRustJournalProducer as p,repairedRustJournalUploads} from "./lib/rust-journal-keys.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson as read} from "./lib/candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./lib/candidate-direct-fin-host-replay.mjs";
import {openStockRustJournal} from "./lib/stock-rust-journal.mjs";
const [checkout,route,destination,...extra]=process.argv.slice(2);assert.ok(journalRoutes.includes(route)&&destination&&!extra.length);const cwd=await realpath(checkout),out=resolve(destination);assert.equal(cwd,await realpath(process.cwd()));const inputs=await repairedRustJournalInputs(cwd),hash=v=>sha256(canonicalJson(v));
const spec={verifier: p.verifier,groups: journalRoutes,workflow: "repaired-rust-journal.yml",tag: "ci/vo1224-repaired-rust-journal/",title: "Build both Rust IO crate pairs twice with compiler captures",start: "clean native Rust Journal compiler build",finish: "Verified native Rust Journal compiler builds: ",steps: ["Check out the verifier","Check out the immutable candidate","Verify immutable Rust IO sources and prepare pinned compilers","Retain the locked synchronous Cargo dependency closure","Capture both cold Rust IO builds for each author route",...journalRoutes.map(r=>"Retain "+r+" Rust IO archives and both compiler captures")],uploads: Object.fromEntries(journalRoutes.map(r=>[r,["rust-journal-builds-"+r+"-"+product+"-",192]]))};
const origin=fetchCandidateTrialOrigin(spec,{run: p.run,job: p.job}),uploads={};for(const route of journalRoutes)
{const a=origin.uploads[route];uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};}assert.deepEqual(uploads,repairedRustJournalUploads);await mkdir(out);
const record=await withBoundedCandidateArchive(origin.uploads[route],null,192,async root=>{
	await assertTrialNames(root,["first","second","group.json","handoff","registry"]);await assertTrialNames(join(root,"registry"),["dependencies.json","rust-dependencies.tar.gz"]);const registry=await read(join(root,"registry/dependencies.json"));assert.equal(hash(registry),"afe1c797be9c88992f01504abc61824dbbbfd37cfb1a3d367411df0d4b45279c");const seed=await readFile(join(root,"registry",registry.archive));assert.equal(sha256(seed),registry.sha256);const trials=[],roots=new Set(),handoff=join(root,"handoff"),{receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))]);
	for(const pass of ["first","second"])
	{
		const dir=join(root,pass);await assertTrialNames(dir,["capture.json","data.json"]);const data=await read(join(dir,"data.json")),capture=await read(join(dir,"capture.json"));assert.deepEqual([capture.route,capture.pass],[route,pass]);assert.deepEqual(data.receipt,receipt);checkRustJournalCapture(capture,data,roots);trials.push({capture,data});
	}
	assert.equal(roots.size,4);assert.deepEqual(trials[0].data,trials[1].data);const data=trials[0].data,opened=await openStockRustJournal(handoff,data);const group=await read(join(root,"group.json"));assert.deepEqual(group,{product,verifier: p.verifier,route,sources: inputs.sources,registry: hash(registry),trials: trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data)}))});assert.deepEqual(group.trials.map(t=>t.semantic),origin.builds[route]);await cp(handoff,join(out,"handoff"),{recursive: true,errorOnExist: true,force: false});await cp(join(root,"registry"),join(out,"registry"),{recursive: true,errorOnExist: true,force: false});
	return {product,verifier: p.verifier,route,sources: inputs.sources,registry,provenance: {kind: "authenticated-repaired-producer",hosted: {run: p.run,job: p.job,attempt: 1},log: origin.log,comparison: origin.comparison,uploads},group,trials,data,opened};
});
await writeFile(join(out,"consumer.rs"),inputs.client,{flag: "wx"});await writeFile(join(out,"observations.rs"),inputs.boundary,{flag: "wx"});await writeFile(join(out,"origin.json"),canonicalJson(record),{flag: "wx"});console.log("Authenticated repaired Rust Journal handoff "+route+" "+hash(record));
