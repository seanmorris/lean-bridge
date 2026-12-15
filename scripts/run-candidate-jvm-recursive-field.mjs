/** @file Build the frozen Recursive package twice per route and call Envelope.tree from each installed JVM facade. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {access,copyFile,cp,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {managedSignatureColdBuild,managedSignatureRevision} from "./lib/managed-signature-cold-build.mjs";
import {recursiveFieldAuthor,recursiveFieldSites} from "./lib/candidate-portable-recursive-field.mjs";
import {checkFieldCompiler,fieldClients,fieldInputs,fieldPackage,fieldObservations,fieldProfiles,fieldRejection,fieldRoutes} from "./lib/candidate-jvm-recursive-field.mjs";
import {lockedMavenRecord,readMavenLock,verifyMavenSeedMembers} from "./lib/candidate-jvm-maven-prerequisites.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(checkout&&destination);
const candidate=managedSignatureRevision(extra),repair=extra.length>0;
const cwd=await realpath(checkout);assert.equal(await realpath("."),cwd);
const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)));
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const sources={},hash=x=>sha256(canonicalJson(x)),frozen=async p=>{const bytes=await readFile(p);assert.deepEqual(bytes,git("show",candidate+":"+p));sources[p]=sha256(bytes);return bytes;};
const targets={maven: {name: "org.leanbridge:recursive",version: "1.0.0"}},author=await recursiveFieldAuthor(load,frozen,targets),clients=await fieldClients();
for(const p of ["tests/fixtures/type-corpus/consumers/Wire.java","tests/helpers/type-corpus-jvm.mjs","tests/helpers/type-corpus-jvm-tools.mjs","tests/helpers/type-corpus-compiler.mjs","src/release/native-maven.mjs","src/build/canonical-build.mjs","package-lock.json"])await frozen(p);
for(const p of fieldProfiles)
{sources["verifier:"+p]=sha256(clients[p]);sources["verifier:"+p+"-invalid"]=sha256(fieldRejection(p).source);}
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{reviewedContractDifference}=await load("src/analyze/reviewed-source.mjs");
const prepare=async(dir,route)=>{const config=await author.configure(dir,route);return {config,tree: (await inspectLeanProject(dir)).sourceTreeSha256};};
const save=(dir,n,x)=>writeFile(join(dir,n),canonicalJson(x),{flag: "wx"});
const scratch=await mkdtemp(join(tmpdir(),"maven-recursive-field-"));try
{
	const trees=[];for(const r of fieldRoutes)trees.push((await prepare(join(scratch,r),r)).tree);
	const identity={trees,inputs: hash(sources),review: hash(author.review),sites: author.sites};
	assert.deepEqual(identity,fieldInputs);
	if(destination==="--preflight")
	{console.log(canonicalJson(identity));}
	else
	{
		const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);const out=resolve(destination);await mkdir(out);
		const {nativeFixtureEnvironment,copiedCleanEnvironment}=await load("tests/helpers/copied-fixture-install.mjs")
			, {buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs")
			, {installedJvmCorpus}=await load("tests/helpers/type-corpus-jvm.mjs"),environment=nativeFixtureEnvironment(fieldProfiles);
		const dependencies=lockedMavenRecord(await readMavenLock()),feed=process.env.LEAN_BRIDGE_FIELD_MAVEN_FEED;
		verifyMavenSeedMembers(await readFile(feed),dependencies);
		const grouped={},roots=new Set();
		for(const [i,route] of fieldRoutes.entries())
		{
			const dest=join(out,route);await mkdir(dest);const trials=[];
			for(const pass of ["first","second"])
			{
				console.log(route+"/"+pass+": build Recursive and exercise Envelope.tree in Java and Kotlin");
				const evidence=join(dest,pass);await mkdir(evidence);const handoff=join(evidence,"handoff"),authorRoot=await mkdtemp(join(scratch,"author-"));
				const project=join(authorRoot,"project"),release=join(authorRoot,"release"),{tree,config}=await prepare(project,route);assert.equal(tree,trees[i]);
				const options={projectRoot: project,outputRoot: release,targets: ["maven"],environment,cache: {policy: "off",directory: null}};
				const product=await buildCanonicalProject(options);
				const raw=await readFile(join(release,"native/component/model.json")),model=JSON.parse(raw),binding=product.bindingIrSha256;
				assert.deepEqual(recursiveFieldSites(model.bindingIr),author.sites);assert.equal(reviewedContractDifference(author.review,model.bindingIr),null);
				assert.deepEqual([model.bindingIrSha256,model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.reviewedBindingIr?.sourceSha256??null],
					[binding,tree,route==="reviewed-ir"?identity.review:null]);
				const {receipt,receiptSha256}=await retainPackageSetEvidence(release,handoff),pkg=fieldPackage(receipt.packages);assert.equal(receipt.source.treeSha256,tree);
				const compiler=repair?await managedSignatureColdBuild(options,product,candidate,route,pass,raw,tree,["maven"]):null;
				if(repair)checkFieldCompiler(compiler,{route,pass,tree,model: sha256(raw),binding,pkg,receipt: receiptSha256,config,roots});
				await writeFile(join(evidence,"model.json"),raw,{flag: "wx"});await save(evidence,"lean-bridge.exports.json",config);
				if(route==="reviewed-ir")await save(evidence,"reviewed.binding-ir.json",author.review);
				await rm(authorRoot,{recursive: true});await assert.rejects(access(authorRoot),{code: "ENOENT"});
				const runs={},observations={};for(const p of fieldProfiles)
				{
					const isolated=await mkdtemp(join(scratch,"application-")),copy=join(isolated,"handoff");
					await cp(handoff,copy,{recursive: true});await copyFile(feed,join(copy,dependencies.archive));
					const result=await installedJvmCorpus({
						library: {jvmModule: "org.leanbridge.recursive"}
						, profile: p
						, consumer: join(isolated,"client")
						, handoff: copy
						, pkg
						, dependencies
						, environment
						, clean: copiedCleanEnvironment
						, fixture: {source: k=>clients[k],signatures: ()=>canonicalJson(author.sites),rejections: k=>[fieldRejection(k)],removeHandoffBeforeExecution: true}});
					observations[p]=fieldObservations(p,result,pkg,binding,author.sites,clients[p]);await save(evidence,p+".json",result);runs[p]=hash(result);await rm(isolated,{recursive: true});
				}
				const semantic={tree,model: sha256(raw),binding,sites: author.sites,package: pkg,receipt: receiptSha256,observations};
				const trial={candidate,verifier,route,pass,sources,runs,semantic,...repair?{compiler}:{}};await save(evidence,"trial.json",trial);trials.push({original: hash(trial),semantic: hash(semantic)});
				console.log(route+"/"+pass+" installed Envelope.tree "+hash(semantic));
			}
			assert.equal(trials[0].semantic,trials[1].semantic);assert.notEqual(trials[0].original,trials[1].original);
			const group={candidate,verifier,route,trials,sources};await save(dest,"group.json",group);grouped[route]=hash(group);
		}
		if(repair)assert.equal(roots.size,8);clean();console.log("Verified Maven recursive field groups: "+hash(grouped));
	}
}finally
{await rm(scratch,{recursive: true});}
