/** @file Inspect both Maven handoffs, restore by coordinate and run fresh original and scalar boundary applications. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {readClosedPackageZip} from "../tests/helpers/closed-package-zip.mjs";
import {adaptSubtypeCaller,checkSubtypeDeclaration,configureSubtype,directSite,subtypePins} from "./lib/candidate-direct-subtype.mjs";
import {scalarInputs,scalarObserved,scalarSettings,scalarTrees} from "./lib/jvm-direct-subtype.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {readTrialJson,assertTrialNames} from "./lib/candidate-trial-handoff.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkFinHandoffTree} from "./lib/candidate-direct-fin-host-replay.mjs";
import {callbackJvmLibraries} from "./lib/candidate-callback-maven-mirror.mjs";
import {withRepairedMavenInstaller} from "./lib/repaired-jvm-resolution.mjs";
import {compileResolvedMavenClient} from "./lib/repaired-owned-maven-installs.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";

const [checkout,out,...extra]=process.argv.slice(2);assert.ok(checkout&&out&&!extra.length);
const hash=v=>sha256(canonicalJson(v)),cwd=await realpath(checkout),inputs=await scalarInputs(cwd,product);
const {reviewedContractDifference}=await inputs.load("src/analyze/reviewed-source.mjs");
const verifier="1bd6b0dca107e05ac53c1b7ef3576118ab33d3cd",hosted={run: 49198402044,job: 151349836768},routes=Object.keys(scalarTrees);
const spec={
	verifier
	, workflow: "repaired-jvm-direct-subtype.yml"
	, tag: "ci/vo1224-repaired-jvm-direct-subtype/"
	, groups: routes
	, title: "Build and install both Maven scalar Subtype selections twice"
	, steps: ["Check out the verifier","Check out the repaired product","Check both author routes and prepare the pinned compilers","Check and seed offline Maven prerequisites","Compile both routes twice and run the independent Java and Kotlin applications",...routes.map(r=>"Retain "+r+" Maven scalar archives and callers")]
	, start: "clean Maven scalar build and installed Subtype callers"
	, finish: "Verified Maven scalar Subtype routes: "
	, uploads: Object.fromEntries(routes.map(r=>[r,["maven-direct-subtype-"+r+"-",192]]))};
const origin=fetchCandidateTrialOrigin(spec,hosted),groups={},records={},roots=new Set();
for(const route of routes)
{
	const a=origin.uploads[route],reviewed=route==="reviewed-ir",scratch=await mkdtemp(join(tmpdir(),"scalar-maven-receiver-"));
	try
	{
		const cfg=await configureSubtype(cwd,join(scratch,"project"),route,inputs.review,scalarSettings);
		await rm(join(scratch,"project"),{recursive: true});
		await withBoundedCandidateArchive(a,null,192,async root=>{
			await assertTrialNames(root,["first","second","handoff","second-handoff","group.json"]);
			const group=await readTrialJson(join(root,"group.json")),paired=[],passes=[],stock={};
			for(const [i,pass] of ["first","second"].entries())
{
				const dir=join(root,pass),handoff=join(root,i?"second-handoff":"handoff"),modelBytes=await readFile(join(dir,"model.json")),m=JSON.parse(modelBytes),ir=m.bindingIr;
				assert.deepEqual(await readTrialJson(join(dir,"lean-bridge.exports.json")),cfg);if(reviewed)assert.deepEqual(await readTrialJson(join(dir,"api.binding-ir.json")),inputs.review);
				checkSubtypeDeclaration(ir);assert.equal(reviewedContractDifference(inputs.review,ir),null);
				const binding=hashBindingIr(ir),model=sha256(modelBytes),tree=scalarTrees[route],review=reviewed?subtypePins.review:null;
				assert.deepEqual([m.bindingIrSha256,m.sourceIdentity.sourceTreeSha256,m.sourceIdentity.reviewedBindingIr?.sourceSha256??null],[binding,tree,review]);
				assert.deepEqual(m.exports.filter(e=>e.name==="StructuralSubtypes.scalar").map(e=>e.refinements),[directSite]);
				const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")}),[pkg]=receipt.packages;
				assert.deepEqual(await readTrialJson(join(dir,"package-set-receipt.json")),receipt);
				assert.deepEqual(await readFile(join(dir,"package-set-receipt.json.sha256")),await readFile(join(handoff,"package-set-receipt.json.sha256")));
				assert.deepEqual([receipt.packages.length,pkg.name,pkg.version,pkg.ecosystem,pkg.target,pkg.role,pkg.runtimeDelivery,pkg.requires],[1,scalarSettings.maven.name,"1.0.0","maven","maven","component","embedded",[]]);
				assert.deepEqual(receipt.profiles,[{id: "native-library-v1",bindingIrSha256: binding,runtimeIdentity: pkg.runtimeIdentity}]);assert.equal(receipt.source.treeSha256,tree);
				const [jar,pom]=pkg.artifacts;assert.deepEqual(pkg.artifacts.map(v=>v.path),["archives/structuralsubtypes-1.0.0.jar","archives/structuralsubtypes-1.0.0.pom"]);
				await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",jar.path,pom.path]);
				const zip=readClosedPackageZip(await readFile(join(handoff,jar.path))),base="META-INF/lean-bridge/",inner=base+"package-receipt.json",manifest=JSON.parse(zip.get(inner));
				assert.deepEqual([...zip.keys()].sort(),[...Object.keys(manifest.files),inner].sort());
				for(const [p,f] of Object.entries(manifest.files))
{const b=zip.get(p);assert.deepEqual({bytes: b.length,sha256: sha256(b)},f);}
				assert.deepEqual([manifest.name,manifest.kind,manifest.glibcMinimumVersion,manifest.runtimeIdentity,manifest.bindingIrSha256],[pkg.name,"lean-bridge-ordinary-maven-package","2.38",pkg.runtimeIdentity,binding]);
				assert.deepEqual(zip.get(base+"component/model.json"),modelBytes);assert.deepEqual(JSON.parse(zip.get(base+"component/binding-ir.json")),ir);
				assert.deepEqual(zip.get("META-INF/maven/org.leanbridge/structuralsubtypes/pom.xml"),await readFile(join(handoff,pom.path)));
				for(const prefix of ["","kotlin/"])assert.equal(zip.get("org/leanbridge/structuralsubtypes/"+prefix+"Api.class").readUInt32BE(0),0xcafebabe);
				const trial=await readTrialJson(join(dir,"trial.json")),capture=trial.capture,archives={maven: pkg.artifacts},digest=result.receiptSha256;
				const release={sourceTree: tree,binding,model,receipt: digest,archives,contract: directSite};assert.deepEqual(trial.release,release);
				assert.deepEqual(capture,{product,route,pass,author: capture.author,output: capture.output,cache: {policy: "off",directory: null},targets: ["maven"],tree,receipt: digest,binding,runtime: pkg.runtimeIdentity,archives,model,config: hash(cfg),review});
				for(const id of [capture.author,capture.output])
{assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id));roots.add(id);}
				const observations={};assert.deepEqual(Object.keys(trial.clients).sort(),["java","kotlin"]);
				for(const h of ["java","kotlin"])
{
					const obs=scalarObserved(h,trial.clients[h]),callers=[inputs.client[h],inputs.bounds[h]].map(b=>adaptSubtypeCaller(b,route));
					assert.deepEqual([obs.archive,obs.resolution.pom,obs.callers],[jar.sha256,pom.sha256,callers.map(b=>sha256(b))]);observations[h]=obs;
					if(!i)
{
						const original={archiveSha256: jar.sha256,pomSha256: pom.sha256,resolvedDependencies: Object.entries(callbackJvmLibraries).map(([mavenPath,sha256])=>({mavenPath,sha256}))};
						stock[h]=await withRepairedMavenInstaller(install=>install("structuralsubtypes",handoff,original,async input=>{
							const apps=[];for(const [j,code] of callers.entries())apps.push(await compileResolvedMavenClient(input,h,code,obs.outputs[j][0],false,h==="java"&&j===0));
							return apps;
						}));
}
}
				assert.deepEqual([trial.route,trial.pass],[route,pass]);
				const semantic=hash({release,observations});assert.equal(semantic,origin.builds[route][i]);
				paired.push({original: hash(trial),semantic});passes.push({capture,release,observations,inner: sha256(zip.get(inner))});
}
			assert.deepEqual(group,{candidate: product,verifier,route,sources: inputs.sources,bounds: Object.fromEntries(Object.entries(inputs.bounds).map(([h,b])=>[h,sha256(b)])),tools: {javac: "javac 22.0.2"},trials: paired});
			assert.notEqual(paired[0].original,paired[1].original);assert.equal(paired[0].semantic,paired[1].semantic);
			assert.deepEqual(passes[0].release,passes[1].release);assert.deepEqual(passes[0].observations,passes[1].observations);
			groups[route]=hash(group);records[route]={upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest},group,passes,stock};
			console.log("Verified both "+route+" builds and fresh stock scalar applications.");
		});
	}finally
	{await rm(scratch,{recursive: true});}
}
assert.equal(roots.size,8);assert.equal(hash(groups),origin.comparison);
const raw=canonicalJson({product,verifier,scope: "installed-jvm-direct-subtype-parameters",hosted: origin.hosted,log: origin.log,comparison: origin.comparison,records});
await writeFile(out,raw,{flag: "wx"});console.log("Verified direct Maven Subtype receipt",sha256(raw));
