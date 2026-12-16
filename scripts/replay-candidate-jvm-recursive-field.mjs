/** @file Offline reinstall of each distinct JAR, authenticated against the four original Maven builds. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,cp,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {managedSignatureRevision} from "./lib/managed-signature-cold-build.mjs";
import {checkFieldCompiler,fieldClients,fieldInputs,fieldPackage,fieldObservations,fieldProfiles,fieldRejection,fieldRoutes} from "./lib/candidate-jvm-recursive-field.mjs";
import {moveRecursiveJvmField} from "./lib/repaired-jvm-recursive-field-move.mjs";
import {fieldProducer,fieldOrigin,inspectFieldJar} from "./lib/candidate-jvm-recursive-field-archive.mjs";
import {recursiveFieldAuthor} from "./lib/candidate-portable-recursive-field.mjs";
import {lockedMavenRecord,readMavenLock,verifyMavenSeedMembers} from "./lib/candidate-jvm-maven-prerequisites.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson} from "./lib/candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./lib/candidate-direct-fin-host-replay.mjs";
const [checkout,out,...extra]=process.argv.slice(2);assert.ok(checkout&&out);
const candidate=managedSignatureRevision(extra),repair=extra.length>0;
const cwd=await realpath(checkout);assert.equal(await realpath("."),cwd);const load=p=>import(pathToFileURL(join(cwd,p)));
const git=(...args)=>execFileSync("git",args,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const hash=x=>sha256(canonicalJson(x)),frozen=async p=>{const b=await readFile(p);assert.deepEqual(b,git("show",candidate+":"+p));return b;};
const {installedJvmCorpus}=await load("tests/helpers/type-corpus-jvm.mjs"),{nativeFixtureEnvironment,copiedCleanEnvironment}=await load("tests/helpers/copied-fixture-install.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{reviewedContractDifference}=await load("src/analyze/reviewed-source.mjs");
const targets={maven: {name: "org.leanbridge:recursive",version: "1.0.0"}},author=await recursiveFieldAuthor(load,frozen,targets),clients=await fieldClients();
assert.equal(hash(author.review),fieldInputs.review);assert.deepEqual(author.sites,fieldInputs.sites);
const dependencies=lockedMavenRecord(await readMavenLock()),feed=process.env.LEAN_BRIDGE_FIELD_MAVEN_FEED;verifyMavenSeedMembers(await readFile(feed),dependencies);
const {verifier,run,job}=repair?{verifier: "f2f6a69c109d4bfc821310b274df8ea504b9b942",run: 49197146192,job: 151345732370}:fieldProducer;
const spec=repair?{...fieldOrigin,verifier,tag: "ci/vo1224-repaired-jvm-recursive-field/"}:fieldOrigin;
const origin=fetchCandidateTrialOrigin(spec,{run,job}),uploads={},groups={},routes={},roots=new Set(),captures={},stock={};
for(const [i,route] of fieldRoutes.entries())
{
	const a=origin.uploads[route],reviewed=i===1;uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
	const scratch=await mkdtemp(join(tmpdir(),"field-replay-"));try
	{
		const project=join(scratch,"author"),config=await author.configure(project,route),tree=(await inspectLeanProject(project)).sourceTreeSha256;
		assert.equal(tree,fieldInputs.trees[i]);await rm(project,{recursive: true});
		await withBoundedCandidateArchive(a,null,192,async root=>{
			if(repair)
{stock[route]={};captures[route]={};}
			await assertTrialNames(root,["first","second","group.json"]);const g=await readTrialJson(join(root,"group.json")),sources=g.sources,trials=[];
			assert.equal(hash(sources),fieldInputs.inputs);
			for(const [p,digest] of Object.entries(sources))
{
				if(p.startsWith("verifier:"))
{const k=p.slice(9),lang=k.split("-")[0];assert.ok(fieldProfiles.includes(lang));
					assert.equal(k===lang?sha256(clients[lang]):sha256(fieldRejection(lang).source),digest);}
				else assert.equal(sha256(await frozen(p)),digest,p);
}
			for(const [j,pass] of ["first","second"].entries())
{
				const dir=join(root,pass),handoff=join(dir,"handoff");
				await assertTrialNames(dir,["handoff","model.json","lean-bridge.exports.json","trial.json","java.json","kotlin.json",...reviewed?["reviewed.binding-ir.json"]:[]]);
				assert.deepEqual(await readTrialJson(join(dir,"lean-bridge.exports.json")),config);if(reviewed)assert.deepEqual(await readTrialJson(join(dir,"reviewed.binding-ir.json")),author.review);
				const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")}),pkg=fieldPackage(receipt.packages);
				await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",...pkg.artifacts.map(x=>x.path)]);
				const jar=await inspectFieldJar(dir,receipt,pkg,tree,reviewed);assert.equal(reviewedContractDifference(author.review,jar.ir),null);
				const runs={},observations={};for(const p of fieldProfiles)
{
					const raw=await readTrialJson(join(dir,p+".json"));runs[p]=hash(raw);
					const obs=fieldObservations(p,raw,pkg,jar.binding,author.sites,clients[p]);assert.equal(obs.installed,jar.inner);assert.deepEqual(obs.libraries,jar.libs);
					if(j===0)
{
						const isolated=await mkdtemp(join(scratch,"fresh-")),copy=join(isolated,"handoff");await cp(handoff,copy,{recursive: true});await copyFile(feed,join(copy,dependencies.archive));
						const fresh=await installedJvmCorpus({
							library: {jvmModule: "org.leanbridge.recursive"}
							, profile: p
							, consumer: join(isolated,"client")
							, handoff: copy
							, pkg
							, dependencies
							, environment: nativeFixtureEnvironment(fieldProfiles)
							, clean: copiedCleanEnvironment
							, fixture: {source: k=>clients[k],signatures: ()=>canonicalJson(author.sites),rejections: k=>[fieldRejection(k)],removeHandoffBeforeExecution: true,captureRuntimeExecutions: true}});
						const launches=fresh.jvm.runtimeExecutions;
						assert.equal(launches.length,2);
						for(const launch of launches)
						{
							assert.deepEqual([launch.code,launch.stderr],[0,""]);
							assert.deepEqual(JSON.parse(launch.stdout),launch.observation);
							assert.deepEqual(launch.observation.results,fresh.observation.results.filter(r=>r.status!=="rejected-at-compile-time"));
						}
						assert.deepEqual(fieldObservations(p,fresh,pkg,jar.binding,author.sites,clients[p]),obs);
						if(repair)stock[route][p]=await moveRecursiveJvmField(isolated,p,fresh);
						await rm(isolated,{recursive: true});
}
					observations[p]=obs;
}
				const semantic={tree,model: jar.model,binding: jar.binding,sites: author.sites,package: pkg,receipt: result.receiptSha256,observations};
				const trial=await readTrialJson(join(dir,"trial.json"));
				if(repair)
{
					checkFieldCompiler(trial.compiler,{route,pass,tree,model: jar.model,binding: jar.binding,pkg,receipt: result.receiptSha256,config,roots});
					captures[route][pass]=trial.compiler;
}
				assert.deepEqual(trial,{candidate,verifier,route,pass,sources,runs,semantic,...repair?{compiler: trial.compiler}:{}});
				assert.equal(hash(semantic),origin.builds[route][j]);trials.push({original: hash(trial),semantic: hash(semantic)});
				if(j===0)routes[route]={semantic,facades: jar.facades};
				else
{assert.deepEqual(routes[route].semantic,semantic);assert.deepEqual(routes[route].facades,jar.facades);}
}
			assert.notEqual(trials[0].original,trials[1].original);assert.deepEqual(g,{candidate,verifier,route,trials,sources});groups[route]=hash(g);
			Object.assign(routes[route],{trials,group: groups[route]});console.log("Verified all "+route+" builds and reinstalled both public recursive-field callers.");
		});
	}finally
	{await rm(scratch,{recursive: true});}
}
const [a,b]=fieldRoutes.map(r=>routes[r].semantic);assert.notEqual(a.receipt,b.receipt);assert.notEqual(a.package.artifacts.find(f=>f.path.endsWith(".jar")).sha256,b.package.artifacts.find(f=>f.path.endsWith(".jar")).sha256);
assert.equal(a.package.runtimeIdentity,b.package.runtimeIdentity);assert.equal(hash(groups),origin.comparison);
if(repair)assert.equal(roots.size,8);
const r={schemaVersion: 1,scope: "installed-java-and-kotlin-recursive-record-fields",candidate,verifier,hosted: {...origin.hosted,uploads},log: origin.log,comparison: origin.comparison,inputs: fieldInputs,routes,...repair?{captures,stock}:{}};
await writeFile(out,canonicalJson(r),{flag: "wx"});console.log("Verified Maven recursive field receipt: "+hash(r));
