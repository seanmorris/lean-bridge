/** @file Exercise each genuine release twice and bind each consumer record to its own clean producer. */
import assert from "node:assert/strict";
import {constants} from "node:fs";
import {copyFile,lstat,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkDirectFinDeclarations,configureDirectFin,directFinContract,directFinRoutes} from "./candidate-direct-fin.mjs";
import {portableFinReview} from "./candidate-direct-fin-portable.mjs";
import {managedSignatureColdBuild} from "./managed-signature-cold-build.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const hash=v=>sha256(canonicalJson(v)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
/**
 * Lane-specific code supplies host tools and source-free callers; only this driver sees the author.
 *
 * @param checkout - Path to the immutable producer checkout.
 * @param dest - Destination for verified application evidence.
 * @param lane - Target-specific installation and verification settings.
 */
export async function runDirectFinHosts(checkout,dest,lane)
{
	const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));
	const kind=lane.kind??"Fin";
	const product=lane.product??corpusCandidate;assert.ok([corpusCandidate,workshopPackageProduct].includes(product));
	const inputs=await lane.inputs(cwd),{load,sources,review}=inputs,{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
	const reviewSha=lane.reviewSha??portableFinReview,checkDeclarations=lane.checkDeclarations??checkDirectFinDeclarations,refinements=lane.refinements??directFinContract;
	assert.equal(hash(sources),lane.sources);checkDeclarations(review);assert.equal(hash(review),reviewSha);
	const targets=Object.keys(lane.settings).sort(),configure=async(root,route)=>{
		const c=await (lane.configure??configureDirectFin)(cwd,root,route,review,lane.settings),configured=(await lane.prepareAuthor?.(root,c,route))??c;
		assert.equal((await inspectLeanProject(root)).sourceTreeSha256,lane.trees[route]);return configured;
	};
	if(dest==="--preflight")
	{
		const t=await mkdtemp(join(tmpdir(),"lb-fin-host-inputs-"));
		try
		{for(const r of directFinRoutes)await configure(join(t,r),r);}finally
		{await rm(t,{recursive: true});}
		console.log("Verified independent "+lane.name+" "+kind+" inputs and public applications.");return;
	}
	const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
	const {buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{reviewedContractDifference}=await load("src/analyze/reviewed-source.mjs");
	const {copyPackageSetHandoff,retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
	const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
	const {nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs"),base=nativeFixtureEnvironment(Object.keys(lane.hosts));
	const env=lane.environment?await lane.environment(base,load):base,tools=await lane.tools(env);
	const output=resolve(dest),groups={},clientFailures=[];await mkdir(output);
	for(const route of directFinRoutes)
	{
		const folder=join(output,route),trials=[],reviewed=route==="reviewed-ir";await mkdir(folder);
		for(const pass of ["first","second"])
		{
			console.log(route+"/"+pass+": clean "+lane.name+" build and installed "+kind+" callers");
			const tmp=await mkdtemp(join(tmpdir(),"lb-fin-host-trial-")),dir=join(folder,pass);await mkdir(dir);
			try
			{
				const author=join(tmp,"author"),projectRoot=join(author,"project"),outputRoot=join(author,"release"),handoff=join(tmp,"handoff");await mkdir(author);
				const cfg=await configure(projectRoot,route);
				const options={projectRoot,outputRoot,targets,environment: env,cache: {policy: "off",directory: null}};
				const built=await buildCanonicalProject(options).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
				const modelBytes=await readFile(join(outputRoot,lane.modelPath??"native/component/model.json")),model=JSON.parse(modelBytes);
				const capture=product===workshopPackageProduct?await (lane.captureBuild??managedSignatureColdBuild)(options,built,product,route,pass,modelBytes,lane.trees[route],lane.captureTargets):null;
				assert.equal(model.bindingIrSha256,built.bindingIrSha256);assert.equal(reviewedContractDifference(review,model.bindingIr),null);checkDeclarations(model.bindingIr);
				const contract=lane.checkModel?await lane.checkModel(model,route,outputRoot,load,dir):null;
				if(!lane.checkModel)
				{assert.equal(model.exports.length,Object.keys(refinements).length);assert.deepEqual(Object.fromEntries(model.exports.map(e=>[e.name,e.refinements])),refinements);}
				assert.equal(model.sourceIdentity.sourceTreeSha256,lane.trees[route]);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),reviewed);
				if(reviewed)assert.deepEqual([model.sourceIdentity.reviewedBindingIr.source,model.sourceIdentity.reviewedBindingIr.sourceSha256],[canonicalJson(review),reviewSha]);
				const extra=await lane.packageSet?.(outputRoot,model);await copyPackageSetHandoff(outputRoot,handoff);await rm(author,{recursive: true});await assert.rejects(lstat(author),{code: "ENOENT"});
				const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
				assert.equal(receipt.source.treeSha256,lane.trees[route]);
				const archives=lane.archives?lane.archives(receipt.packages):Object.fromEntries(receipt.packages.map(p=>[p.target,p.artifacts]));
				assert.deepEqual((lane.archives?[...new Set(receipt.packages.map(p=>p.target))]:receipt.packages.map(p=>p.target)).sort(),targets);
				if(pass==="first")await retainPackageSetEvidence(handoff,join(folder,"handoff"));
				else if(lane.retainSecond)await retainPackageSetEvidence(handoff,join(folder,"second-handoff"));
				for(const f of ["package-set-receipt.json","package-set-receipt.json.sha256"])await copyFile(join(handoff,f),join(dir,f),constants.COPYFILE_EXCL);
				await writeFile(join(dir,"model.json"),modelBytes,{flag: "wx"});await save(join(dir,"lean-bridge.exports.json"),cfg);if(reviewed)await save(join(dir,"api.binding-ir.json"),review);
				const release={sourceTree: lane.trees[route],binding: built.bindingIrSha256,model: sha256(modelBytes),receipt: result.receiptSha256,archives,...lane.checkModel?{contract}:{}};
				const clients={},observations={};for(const [h,{target}] of Object.entries(lane.hosts))
				{
					const set=receipt.packages.filter(p=>p.target===target),components=set.filter(p=>p.role==="component");assert.equal(components.length,1);
					try
					{
						const client=await lane.run({profile: h,load,pkg: components[0],packages: set,receipt,extra,route,records: join(dir,"records"),handoff,environment: env,source: inputs.client[h],bounds: inputs.bounds[h]});
						observations[h]=lane.observed(h,client);clients[h]=client;
					}catch(e)
					{
						if(!lane.collectClientFailures)throw e;
						const message=String(e.stack??e).slice(0,4000);
						clientFailures.push({route,pass,host: h,message});console.error(route+"/"+pass+"/"+h+": "+message);
					}
				}
				const trial={route,pass,release,clients,...capture?{capture}:{}},semantic=hash({release,observations});await save(join(dir,"trial.json"),trial);
				if(Object.keys(clients).length===Object.keys(lane.hosts).length)
				{trials.push({semantic,original: hash(trial)});console.log(route+"/"+pass+" verified "+semantic);}
			}finally
			{await rm(tmp,{recursive: true});}
		}
		if(lane.collectClientFailures && trials.length!==2)continue;
		assert.equal(trials[0].semantic,trials[1].semantic);assert.notEqual(trials[0].original,trials[1].original);
		const bounds=Object.fromEntries(Object.entries(inputs.bounds).map(([h,b])=>[h,sha256(b)])),group={candidate: product,verifier,route,sources,bounds,tools,trials};
		await save(join(folder,"group.json"),group);groups[route]=hash(group);
	}
	if(clientFailures.length)
	{
		await save(join(output,"client-failures.json"),{candidate: product,verifier,clientFailures});
		throw new Error(clientFailures.length+" failed installed client runs; incomplete comparisons cannot qualify");
	}
	assert.notEqual(...Object.values(groups));console.log("Verified "+lane.name+" "+kind+" routes: "+hash(groups));
}
