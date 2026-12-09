/** Reconstruct the Dials author inputs, authenticate four original crate pairs and rerun the public applications. */
import assert from "node:assert/strict";
import {mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {dialsInputs,dialsSites,dialsRoutes} from "./lib/candidate-dials.mjs";
import {readDialsCrates,checkRustDialsInstall,rustDialsProducer} from "./lib/candidate-rust-dials-archive.mjs";
import {installRustDials} from "./lib/candidate-rust-immediate-install.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson} from "./lib/candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./lib/candidate-direct-fin-host-replay.mjs";
const treePin="be6b801961072ed9be7a62e884f04c2f684173de6fd529ca4f68397e8011ad9e",hash=v=>sha256(canonicalJson(v));
const {verifier,run,job}=rustDialsProducer,limit=192;
const spec={verifier,groups:dialsRoutes,workflow:"candidate-rust-immediate.yml",tag:"ci/vo1224-rust-immediate/",title:"Rebuild Dials crates twice and exercise relocated Cargo clients",
	steps:["Check out the verifier","Check out the immutable Rust producer","Verify inputs and install the pinned Lean and Rust compilers","Fetch the locked third-party Cargo graph","Exercise both author routes twice and run their registry-resolved clients",
		...dialsRoutes.map(r=>"Retain "+r+" Dials crate pairs and observations")],start:"clean Rust Dials build and registry-resolved clients",finish:"Verified Rust Dials groups: ",uploads:Object.fromEntries(dialsRoutes.map(r=>[r,["rust-immediate-"+r+"-",limit]]))};
const [checkout,out,...extra]=process.argv.slice(2);assert.ok(checkout&&out&&!extra.length);
const inputs=await dialsInputs(await realpath(checkout),"cargo"),sources=inputs.sources;
assert.equal(hash(sources),"cda1a24cf4444e5aa8bbff2015b16a2d9d2cb1aa6ee7d956dc46dfe4ff897176");
const {inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs"),origin=fetchCandidateTrialOrigin(spec,{run,job});
const routes={},uploads={},groups={},reinstalled={};
let publicReview;
for(const route of dialsRoutes){
	const upload=origin.uploads[route];uploads[route]={id:upload.id,bytes:upload.size_in_bytes,digest:upload.digest};
	const reviewed=route==="reviewed-ir",scratch=await mkdtemp(join(tmpdir(),"rust-dials-author-"));
	try{
		const project=join(scratch,"author"),cfg=await inputs.configure(project,route,reviewed?publicReview:undefined),tree=(await inspectLeanProject(project)).sourceTreeSha256;
		if(reviewed)assert.notEqual(tree,treePin);else assert.equal(tree,treePin);
		await withBoundedCandidateArchive(upload,null,limit,async root=>{
			await assertTrialNames(root,["first","second","group.json"]);const g=await readTrialJson(join(root,"group.json")),trials=[],matched=[];
			for(const [i,pass] of ["first","second"].entries()){
				const folder=join(root,pass),handoff=join(folder,"handoff");
				await assertTrialNames(folder,["binding-ir.json","host-export-evidence.json","handoff","trial.json","lean-bridge.exports.json",...reviewed?["dials.binding-ir.json"]:[]]);
				assert.deepEqual(await readTrialJson(join(folder,"lean-bridge.exports.json")),cfg);
				const ir=await readTrialJson(join(folder,"binding-ir.json")),ev=await readTrialJson(join(folder,"host-export-evidence.json"));
				const rawIr=Buffer.from(canonicalJson(ir)),rawEv=Buffer.from(canonicalJson(ev)),sites=dialsSites(ir);
				if(publicReview)assert.deepEqual(ir,publicReview);else publicReview=ir;
				if(reviewed)assert.deepEqual(await readTrialJson(join(folder,"dials.binding-ir.json")),publicReview);
				assert.deepEqual([ev.sourceTreeSha256,ev.reviewedSourceSha256,ev.selection.synchronousIO,ev.selection.asyncIterators,ev.selection.taskExports],[tree,reviewed?hash(publicReview):null,true,[],[]]);
				const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath:join(handoff,"package-set-receipt.json")});
				assert.deepEqual(receipt.source,{treeSha256:tree});const crates=await readDialsCrates(handoff,receipt,ir,ev);
				await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))]);
				const trial=await readTrialJson(join(folder,"trial.json")),install=trial.semantic.install;checkRustDialsInstall(install,crates,inputs);
				const semantic={tree,receipt:result.receiptSha256,ir:hash(ir),elaboration:hash(ev),packages:crates.pair,sites,install};
				assert.deepEqual(trial,{candidate:corpusCandidate,verifier,route,pass,sources,semantic});
				assert.equal(hash(semantic),origin.builds[route][i]);matched.push({original:hash(trial),semantic:hash(semantic)});trials.push(trial);
				if(i===0){
					const fresh=await installRustDials(handoff,receipt.packages,inputs,rawIr,rawEv);checkRustDialsInstall(fresh,crates,inputs);
					reinstalled[route]=fresh;assert.deepEqual(fresh,install);
				}
			}
			assert.deepEqual(trials[0].semantic,trials[1].semantic);assert.notEqual(matched[0].original,matched[1].original);
			assert.deepEqual(g,{candidate:corpusCandidate,verifier,route,trials:matched,sources});groups[route]=hash(g);routes[route]={group:g,trials};
			console.log("Verified and reinstalled the "+route+" Rust Dials crate pair.");
		});
	}finally{await rm(scratch,{recursive:true});}
}
const a=routes["ordinary-source"].trials[0].semantic,b=routes["reviewed-ir"].trials[0].semantic;
assert.notEqual(a.receipt,b.receipt);assert.notEqual(a.packages.component.artifacts[0].sha256,b.packages.component.artifacts[0].sha256);
assert.deepEqual(a.packages.provider,b.packages.provider);assert.equal(hash(groups),origin.comparison);const r={schemaVersion:1,scope:"installed-rust-synchronous-iterator",candidate:corpusCandidate,verifier,hosted:{...origin.hosted,uploads},log:origin.log,comparison:origin.comparison,routes,reinstalled};
await writeFile(out,canonicalJson(r),{flag:"wx"});console.log("Verified Rust Dials receipt: "+hash(r));
