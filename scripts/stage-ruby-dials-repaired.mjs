/** @file Authenticate repaired Ruby compiler captures and prepare exact gems for a separate offline stock replay. */
import assert from "node:assert/strict";
import {cp,mkdir,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {dialsRoutes} from "./lib/candidate-dials.mjs";
import {repairedRubyDialsInputs,rubyDialsPins,checkRubyDialsCapture} from "./lib/repaired-ruby-dials.mjs";
import {repairedRubyDialsProducer as p,repairedRubyDialsUploads} from "./lib/ruby-dials-keys.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson as read} from "./lib/candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./lib/candidate-direct-fin-host-replay.mjs";
import {openStockRubyDials} from "./lib/stock-ruby-dials.mjs";
const [checkout,route,destination,...extra]=process.argv.slice(2);assert.ok(dialsRoutes.includes(route)&&destination&&!extra.length);const cwd=await realpath(checkout),out=resolve(destination);assert.equal(cwd,await realpath(process.cwd()));const inputs=await repairedRubyDialsInputs(cwd),hash=v=>sha256(canonicalJson(v));
const spec={verifier: p.verifier,groups: dialsRoutes,workflow: "repaired-ruby-dials.yml",tag: "ci/vo1224-repaired-ruby-dials/",title: "Build both Ruby iterator gems twice with compiler captures",start: "clean native Ruby Dials compiler build",finish: "Verified native Ruby Dials compiler builds: ",steps: ["Check out the verifier","Check out the immutable candidate","Verify immutable Ruby iterator sources and prepare pinned Lean","Capture both cold Ruby iterator builds for each author route",...dialsRoutes.map(r=>"Retain "+r+" Ruby iterator archives and both compiler captures")],uploads: Object.fromEntries(dialsRoutes.map(r=>[r,["ruby-dials-builds-"+r+"-"+product+"-",192]]))};
const origin=fetchCandidateTrialOrigin(spec,{run: p.run,job: p.job}),uploads={};for(const route of dialsRoutes)
{const a=origin.uploads[route];uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};}assert.deepEqual(uploads,repairedRubyDialsUploads);await mkdir(out);
const record=await withBoundedCandidateArchive(origin.uploads[route],null,192,async root=>{
	await assertTrialNames(root,["first","second","group.json","handoff"]);const trials=[],roots=new Set(),handoff=join(root,"handoff"),{receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))]);
	for(const pass of ["first","second"])
	{
		const dir=join(root,pass);await assertTrialNames(dir,["capture.json","data.json"]);const data=await read(join(dir,"data.json")),capture=await read(join(dir,"capture.json"));assert.deepEqual([capture.route,capture.pass],[route,pass]);assert.deepEqual(data.receipt,receipt);checkRubyDialsCapture(capture,data,roots);trials.push({capture,data});
	}
	assert.equal(roots.size,4);assert.deepEqual(trials[0].data,trials[1].data);const data=trials[0].data,opened=await openStockRubyDials(handoff,data);assert.equal(hash(opened),rubyDialsPins[route].opened);const group=await read(join(root,"group.json"));assert.deepEqual(group,{product,verifier: p.verifier,route,sources: inputs.sources,trials: trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data)}))});assert.deepEqual(group.trials.map(t=>t.semantic),origin.builds[route]);await cp(handoff,join(out,"handoff"),{recursive: true,errorOnExist: true,force: false});
	return {product,verifier: p.verifier,route,sources: inputs.sources,provenance: {kind: "authenticated-repaired-producer",hosted: {run: p.run,job: p.job,attempt: 1},log: origin.log,comparison: origin.comparison,uploads},group,trials,data,opened};
});
await writeFile(join(out,"consumer.rb"),inputs.client,{flag: "wx"});await writeFile(join(out,"observations.rb"),inputs.boundary,{flag: "wx"});await writeFile(join(out,"origin.json"),canonicalJson(record),{flag: "wx"});console.log("Authenticated repaired Ruby Dials handoff "+route+" "+hash(record));
