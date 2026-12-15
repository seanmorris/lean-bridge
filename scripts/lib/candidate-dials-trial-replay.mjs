/** @file Read closed Dials trial groups and independently reproduce installed observations for each author route. */
import assert from "node:assert/strict";
import {mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {dialsInputs,dialsSites,dialsRoutes} from "./candidate-dials.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./candidate-direct-fin-host-replay.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {assertRepairedDialsSources,checkManagedDialsCompiler,repairedManagedDialsReview} from "./repaired-managed-dials-build.mjs";
/**
 * Replay both Dials builds and compare their installed consumers.
 *
 * @param options - Dials producer identity, archive reader and comparison callbacks.
 * @param options.target - Package target for this release.
 * @param options.treePin - Expected author tree digest.
 * @param options.sourcesPin - Expected source inventory digest.
 * @param options.producer - Verified producer receipt.
 * @param options.scope - Expected scope of the retained report.
 * @param options.title - Name of the selected workflow.
 * @param options.spec - Producer settings for this suite.
 * @param options.readArchive - Read the selected release archive.
 * @param options.packageFields - Select the package fields to compare.
 * @param options.check - Verify the recorded trial.
 * @param options.install - Install and check the prepared package.
 * @param options.compareBuilds - Compare the two independent builds.
 * @param options.compareInstalled - Compare installed observations across builds.
 * @param options.repair - Select the repaired product instead of the original control.
 */
export async function replayDials({target,treePin,sourcesPin,producer,scope,title,spec,readArchive,packageFields,check,install,compareBuilds,compareInstalled,repair=false})
{
	const {verifier,run,job}=producer,hash=v=>sha256(canonicalJson(v)),limit=192;
	const [checkout,out,...extra]=process.argv.slice(2);assert.ok(checkout&&out);
	assert.deepEqual(extra,repair&&["nuget","maven"].includes(target)?["--repair"]:[]);
	const product=repair?workshopPackageProduct:corpusCandidate;
	const inputs=await dialsInputs(await realpath(checkout),target,product),sources=inputs.sources;
	if(repair)assertRepairedDialsSources(sources,sourcesPin);else assert.equal(hash(sources),sourcesPin);
	const {inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs"),origin=fetchCandidateTrialOrigin(spec,{run,job});
	const routes={},uploads={},groups={},reinstalled={};
	const roots=new Set();let publicReview=repair?await repairedManagedDialsReview():null;
	for(const route of dialsRoutes)
	{
		const upload=origin.uploads[route];uploads[route]={id: upload.id,bytes: upload.size_in_bytes,digest: upload.digest};
		const reviewed=route==="reviewed-ir",scratch=await mkdtemp(join(tmpdir(),"dials-replay-author-"));
		try
		{
			const project=join(scratch,"author"),cfg=await inputs.configure(project,route,reviewed?publicReview:undefined),tree=(await inspectLeanProject(project)).sourceTreeSha256;
			if(reviewed)assert.notEqual(tree,treePin);else assert.equal(tree,treePin);
			await withBoundedCandidateArchive(upload,null,limit,async root=>{
				await assertTrialNames(root,["first","second","group.json"]);const g=await readTrialJson(join(root,"group.json")),trials=[],matched=[];
				for(const [i,pass] of ["first","second"].entries())
{
					const folder=join(root,pass),handoff=join(folder,"handoff");
					await assertTrialNames(folder,["binding-ir.json","host-export-evidence.json","handoff","trial.json","lean-bridge.exports.json",...reviewed?["dials.binding-ir.json"]:[]]);
					assert.deepEqual(await readTrialJson(join(folder,"lean-bridge.exports.json")),cfg);
					const ir=await readTrialJson(join(folder,"binding-ir.json")),ev=await readTrialJson(join(folder,"host-export-evidence.json"));
					const rawIr=Buffer.from(canonicalJson(ir)),rawEv=Buffer.from(canonicalJson(ev)),sites=dialsSites(ir,target);
					if(publicReview)assert.deepEqual(ir,publicReview);else publicReview=ir;
					if(reviewed)assert.deepEqual(await readTrialJson(join(folder,"dials.binding-ir.json")),publicReview);
					assert.deepEqual([ev.sourceTreeSha256,ev.reviewedSourceSha256,ev.selection.synchronousIO,ev.selection.asyncIterators,ev.selection.taskExports],[tree,reviewed?hash(publicReview):null,true,[],[]]);
					const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
					assert.deepEqual(receipt.source,{treeSha256: tree});const crates=await readArchive(handoff,receipt,ir,ev);
					await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))]);
					const trial=await readTrialJson(join(folder,"trial.json")),observed=trial.semantic.install;check(observed,crates,inputs);
					const semantic={tree,receipt: result.receiptSha256,ir: hash(ir),elaboration: hash(ev),...packageFields(crates),sites,install: observed};
					if(repair)checkManagedDialsCompiler(trial.compiler,{target,receipt,ir,cfg,tree,pass,route,roots});
					assert.deepEqual(trial,{candidate: product,verifier,route,pass,sources,semantic,...repair?{compiler: trial.compiler}:{}});
					assert.equal(hash(semantic),origin.builds[route][i]);matched.push({original: hash(trial),semantic: hash(semantic)});trials.push(trial);
					if(i===0)
{
						const fresh=await install(handoff,receipt.packages,inputs,rawIr,rawEv,...repair?[{repeatRelocated: true}]:[]);check(fresh,crates,inputs);
						reinstalled[route]=fresh;compareInstalled(fresh,observed);
}
}
				assert.deepEqual(trials[0].semantic,trials[1].semantic);assert.notEqual(matched[0].original,matched[1].original);
				assert.deepEqual(g,{candidate: product,verifier,route,trials: matched,sources});groups[route]=hash(g);routes[route]={group: g,trials};
				console.log("Verified and reinstalled the "+route+" "+title+".");
			});
		}finally
		{await rm(scratch,{recursive: true});}
	}
	const a=routes["ordinary-source"].trials[0].semantic,b=routes["reviewed-ir"].trials[0].semantic;
	assert.notEqual(a.receipt,b.receipt);compareBuilds(a,b);
	if(repair)assert.equal(roots.size,8);
	assert.equal(hash(groups),origin.comparison);const r={schemaVersion: 1,scope,candidate: product,verifier,hosted: {...origin.hosted,uploads},log: origin.log,comparison: origin.comparison,routes,reinstalled};
	await writeFile(out,canonicalJson(r),{flag: "wx"});console.log("Verified "+title+" receipt: "+hash(r));
}
