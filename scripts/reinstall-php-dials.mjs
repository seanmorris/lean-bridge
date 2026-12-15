/** @file Authenticate original uploads, reopen exact PHP IO ZIPs, and execute offline Composer installs after relocation. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {dialsRoutes} from "./lib/candidate-dials.mjs";
import {phpDialsProducer} from "./lib/candidate-php-dials-archive.mjs";
import {repairedPhpDialsInputs,phpDialsPins,checkPhpDialsCapture} from "./lib/repaired-php-dials.mjs";
import {phpDialsOriginal,checkPhpDialsControl,phpDialsCases,repairedPhpDialsProducer,phpDialsScope} from "./lib/php-dials-keys.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson as read} from "./lib/candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./lib/candidate-direct-fin-host-replay.mjs";
import {openStockPhpDials,installStockPhpDials} from "./lib/stock-php-dials.mjs";
const [mode,checkout,out,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&out&&!extra.length);
const product=repair?workshopPackageProduct:corpusCandidate,cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));
const inputs=await repairedPhpDialsInputs(cwd,product),producer=repair?repairedPhpDialsProducer:phpDialsProducer,{verifier}=producer,old=phpDialsOriginal(),hash=v=>sha256(canonicalJson(v)),roots=new Set(),groups={},records={};
const spec=repair?{
	verifier
	, groups: dialsRoutes
	, workflow: "repaired-php-dials.yml"
	, tag: "ci/vo1224-repaired-php-dials/"
	, title: "Build both native PHP iterator archives twice with compiler captures"
	, start: "clean native PHP Dials compiler build"
	, finish: "Verified native PHP Dials compiler builds: "
	, steps: ["Check out the verifier","Check out the immutable candidate","Verify immutable PHP iterator sources and prepare pinned Lean","Capture both cold PHP iterator builds for each author route",...dialsRoutes.map(r=>"Retain "+r+" PHP iterator archives and both compiler captures")]
	, uploads: Object.fromEntries(dialsRoutes.map(r=>[r,["php-dials-builds-"+r+"-"+product+"-",192]]))}
	:{verifier,groups: dialsRoutes,workflow: "candidate-php-immediate.yml",tag: "ci/vo1224-php-immediate/",title: "Install the exact native PHP Dials ZIPs with Composer and exercise synchronous iterators",start: "clean native PHP Dials build and Composer install",finish: "Verified native PHP Dials groups: ",steps: ["Check out the verifier","Check out the immutable candidate","Verify both revisions and prepare native PHP, Composer and Lean","Produce both native PHP author selections twice and run the installed applications",...dialsRoutes.map(r=>"Retain "+r+" Dials Composer archives and observations")],uploads: Object.fromEntries(dialsRoutes.map(r=>[r,["php-immediate-"+r+"-",192]]))};
const origin=fetchCandidateTrialOrigin(spec,{run: producer.run,job: producer.job});
const provenance={kind: repair?"authenticated-repaired-producer":"authenticated-historical-control",...repair?{}:{acceptance: hash(old)},hosted: origin.hosted,log: origin.log,comparison: origin.comparison,uploads: {}};
for(const route of dialsRoutes)
{
	const a=origin.uploads[route];provenance.uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
	await withBoundedCandidateArchive(a,null,192,async root=>{
		await assertTrialNames(root,repair?["first","second","group.json","handoff"]:["first","second","group.json"]);
		const group=await read(join(root,"group.json")),trials=[],opened=[];let data;
		for(const [i,pass] of ["first","second"].entries())
{
			const dir=join(root,pass),handoff=repair?join(root,"handoff"):join(dir,"handoff");
			await assertTrialNames(dir,repair?["capture.json","data.json"]:["binding-ir.json","host-export-evidence.json","handoff","trial.json","lean-bridge.exports.json",...route==="reviewed-ir"?["dials.binding-ir.json"]:[]]);
			const {receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
			await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))]);
			if(repair)
{
				const d=await read(join(dir,"data.json")),capture=await read(join(dir,"capture.json"));assert.deepEqual(d.receipt,receipt);checkPhpDialsCapture(capture,d,roots);trials.push({capture,data: d});if(i===0)data=d;else assert.deepEqual(d,data);
}else
{
				const trial=await read(join(dir,"trial.json"));assert.deepEqual(trial,old.routes[route].trials[i]);assert.equal(hash(trial.semantic),origin.builds[route][i]);trials.push(trial);
				const d={configuration: await read(join(dir,"lean-bridge.exports.json")),receipt,ir: await read(join(dir,"binding-ir.json")),elaboration: await read(join(dir,"host-export-evidence.json"))},pin=phpDialsPins[route];
				assert.deepEqual([hash(d.configuration),hash(d.receipt),hash(d.ir),hash(d.elaboration)],[pin.config,pin.receipt,phpDialsPins.review,pin.elaboration]);
				assert.deepEqual(d.ir,inputs.review);if(route==="reviewed-ir")assert.deepEqual(await read(join(dir,"dials.binding-ir.json")),inputs.review);
				if(i===0)data=d;else assert.deepEqual(d,data);
}
			opened.push(await openStockPhpDials(handoff,receipt,data.ir,data.elaboration));
}
		assert.deepEqual(opened[0],opened[1]);
		if(repair)
{assert.deepEqual(group,{product,verifier,route,sources: inputs.sources,trials: trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data)}))});assert.deepEqual(group.trials.map(t=>t.semantic),origin.builds[route]);}
		else assert.deepEqual(group,old.routes[route].group);
		groups[route]=hash(group);const handoff=repair?join(root,"handoff"):join(root,"first/handoff"),stock=await installStockPhpDials(handoff,opened[0],inputs);
		records[route]={...repair?{group,trials}:{original: {group,trials}},data,opened: opened[0],stock};
		console.log(route+": original iterate/fork/close/shutdown and boundary callers passed before and after relocation");
	});
}
if(repair)assert.equal(roots.size,8);assert.equal(hash(groups),origin.comparison);
const result={schemaVersion: 1,scope: phpDialsScope,product,verifier,sources: inputs.sources,provenance,records};
if(repair)phpDialsCases(JSON.parse(await readFile(new URL("../docs/evidence/package-repair-f3376a0/php-dials-control.json",import.meta.url))),result,new Set());else checkPhpDialsControl(result);
const raw=canonicalJson(result);await writeFile(out,raw,{flag: "wx"});console.log("Verified "+(repair?"repaired":"control")+" independent PHP Dials installations "+sha256(raw));
