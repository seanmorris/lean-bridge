/** @file Build four independent author selections and preserve each tested archive before deriving a group digest. */
import assert from "node:assert/strict";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,relative,resolve} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {dialsInputs,dialsSites,dialsRoutes} from "./candidate-dials.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {assertRepairedDialsSources,repairedManagedDialsReview,recordManagedDialsCompiler,managedDialsReviewTrees} from "./repaired-managed-dials-build.mjs";
/**
 * Produce both Dials author routes and record their installed behavior.
 *
 * @param options - Pinned Dials inputs, log markers and installer callbacks.
 * @param options.target - Package target for this release.
 * @param options.treePin - Expected author tree digest.
 * @param options.sourcesPin - Expected source inventory digest.
 * @param options.start - Format the opening marker for a route and build pass.
 * @param options.installed - Format the log prefix for the installed result digest.
 * @param options.finish - Terminal marker for a successful comparison.
 * @param options.inspect - Inspect the recorded producer output.
 * @param options.install - Install and check the prepared package.
 */
export async function runDialsProducer({target,treePin,sourcesPin,start,installed,finish,inspect,install})
{
	const [checkout,dest,...extra]=process.argv.slice(2);assert.ok(checkout&&dest);
	const repaired=extra.length>0;assert.deepEqual(extra,repaired&&["nuget","maven"].includes(target)?["--repair"]:[]);
	const product=repaired?workshopPackageProduct:corpusCandidate;
	const cwd=await realpath(checkout),inputs=await dialsInputs(cwd,target,product),sources=inputs.sources;
	const {inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs"),hash=x=>sha256(canonicalJson(x)),save=(p,obj)=>writeFile(p,canonicalJson(obj),{flag: "wx"});
	if(repaired)assertRepairedDialsSources(sources,sourcesPin);else assert.equal(hash(sources),sourcesPin);
	const independent=repaired?await repairedManagedDialsReview():null;
	const tmp=await mkdtemp(join(tmpdir(),"lb-dials-"));
	try
	{
		if(dest==="--preflight")
		{
			const d=join(tmp,"ordinary");await inputs.configure(d,"ordinary-source");
			assert.equal((await inspectLeanProject(d)).sourceTreeSha256,treePin);
			if(repaired)
			{
				const reviewed=join(tmp,"reviewed");await inputs.configure(reviewed,"reviewed-ir",independent);
				assert.equal((await inspectLeanProject(reviewed)).sourceTreeSha256,managedDialsReviewTrees[target]);
			}
			console.log("Verified Dials inputs "+hash(sources)+ " and "+target+" author tree "+treePin);
		}else
		{
			assert.equal(process.env.LEAN_BRIDGE_CACHE,"off");const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
			const out=resolve(dest);assert.ok(relative(cwd,out).startsWith("../")&&relative(out,cwd).startsWith("../"));await mkdir(out);
			const {buildCanonicalProject}=await inputs.load("src/build/canonical-build.mjs"),{retainPackageSetEvidence}=await inputs.load("tests/helpers/package-set.mjs");
			const results={},roots=new Set();let acceptedReview=independent;
			for(const route of dialsRoutes)
			{
				const archiveRoot=join(out,route);await mkdir(archiveRoot);const trials=[];
				for(const pass of ["first","second"])
				{
					const work=await mkdtemp(join(tmp,"build-")),source=join(work,"source"),output=join(work,"output");
					const evidence=join(archiveRoot,pass);await mkdir(evidence);
					const reviewed=route==="reviewed-ir",cfg=await inputs.configure(source,route,reviewed?acceptedReview:undefined),tree=(await inspectLeanProject(source)).sourceTreeSha256;
					if(reviewed)assert.notEqual(tree,treePin);else assert.equal(tree,treePin);
					console.log(start(route,pass));
					const options={projectRoot: source,targets: [target],outputRoot: output,...repaired?{cache: {policy: "off",directory: null}}:{}};
					const built=await buildCanonicalProject(options);
					const {receipt,receiptSha256}=await retainPackageSetEvidence(output,join(evidence,"handoff"));
					assert.equal(receipt.source.treeSha256,tree);const packageInfo=inspect(receipt.packages);
					for(const n of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(output,n),join(evidence,n));
					const irBytes=await readFile(join(evidence,"binding-ir.json")),evBytes=await readFile(join(evidence,"host-export-evidence.json")),ir=JSON.parse(irBytes),ev=JSON.parse(evBytes);
					const sites=dialsSites(ir,target);assert.equal(irBytes.toString(),canonicalJson(ir));assert.equal(evBytes.toString(),canonicalJson(ev));
					assert.deepEqual([ev.selection.synchronousIO,ev.selection.taskExports,ev.selection.asyncIterators],[true,[],[]]);
					assert.deepEqual([ev.sourceTreeSha256,ev.reviewedSourceSha256],[tree,reviewed?hash(acceptedReview):null]);
					if(acceptedReview)assert.deepEqual(ir,acceptedReview);else acceptedReview=ir;
					await save(join(evidence,"lean-bridge.exports.json"),cfg);
					if(reviewed)await copyFile(join(source,"dials.binding-ir.json"),join(evidence,"dials.binding-ir.json"));
					const compiler=repaired?await recordManagedDialsCompiler({target,options,built,route,pass,tree,receipt,receiptSha256,ir,ev,cfg,roots}):null;
					await rm(work,{recursive: true});
					const observation=await install(join(evidence,"handoff"),receipt.packages,inputs,irBytes,evBytes,...repaired?[{repeatRelocated: true}]:[]);
					const semantic={tree,receipt: receiptSha256,ir: hash(ir),elaboration: hash(ev),...packageInfo,sites,install: observation};
					const trial={candidate: product,verifier,route,pass,sources,semantic,...repaired?{compiler}:{}};
					await save(join(evidence,"trial.json"),trial);trials.push({original: hash(trial),semantic: hash(semantic)});
					console.log(installed(route,pass)+hash(semantic));
				}
				assert.equal(trials[0].semantic,trials[1].semantic);assert.notEqual(trials[0].original,trials[1].original);
				const g={candidate: product,verifier,route,trials,sources};await save(join(archiveRoot,"group.json"),g);results[route]=hash(g);
			}
			if(repaired)assert.equal(roots.size,8);
			assert.notEqual(results[dialsRoutes[0]],results[dialsRoutes[1]]);console.log(finish+hash(results));
		}
	}finally
	{await rm(tmp,{recursive: true,force: true});}
}
