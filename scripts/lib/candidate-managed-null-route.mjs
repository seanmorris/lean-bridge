/** @file Reconstruct a managed author and bind both hosted executions to the actual interface, runtime and caller. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {installedNullPositions} from "./candidate-npm-contracts.mjs";
import {corpusCandidate,successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {repairedNullVerifier} from "./candidate-managed-null-origin.mjs";
import {managedPositions,managedProfiles,managedVerifier} from "./candidate-managed-null-origin.mjs";

const fixture="tests/fixtures/onboarding/host-null/",ext={java: "java",kotlin: "kt",dotnet: "cs"};
const json=async file=>{const bytes=await readFile(file),obj=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(obj));return obj;};
const digest=async p=>sha256(await readFile(p)),hash=x=>assert.match(x,/^[a-f0-9]{64}$/u);
/**
 * Inspect the public members, source identity and entire closed archive in memory.
 *
 * @param group - JVM or .NET.
 * @param file - Original JAR or NuGet package.
 * @param facts - Model, author and public binding hashes from the original handoff.
 * @param runtimeIdentity - Expected embedded runtime manifest digest.
 * @param expectedReview - Canonical independent author review, or null for ordinary source.
 */
async function inspectManagedNull(group,file,facts,runtimeIdentity,expectedReview)
{
	const listing=execFileSync("unzip",["-Z","-t",file],{encoding: "utf8",env: {...process.env,LC_ALL: "C"}});
	const size=Number(listing.match(/(\d+) bytes uncompressed/u)?.[1]);assert.ok(size>0 && size<400*1024**2);
	const files=readClosedPackageZip(await readFile(file)),jvm=group==="jvm",prefix=jvm?"META-INF/lean-bridge/":"lean-bridge/";
	const member=k=>{const b=files.get(k);assert.ok(b,k);return b;},data=k=>JSON.parse(member(prefix+k));
	const r=data("package-receipt.json"),ns=[...files.keys()].sort();
	assert.deepEqual(ns,[prefix+"package-receipt.json",...Object.keys(r.files)].sort());
	assert.equal(r.ecosystem,jvm?"maven":"nuget");
	for(const [name,e] of Object.entries(r.files))
	{const b=member(name);assert.deepEqual(e,{sha256: sha256(b),bytes: b.length});}
	const model=data("component/model.json"),ir=data("component/binding-ir.json");
	assert.equal(sha256(member(prefix+"runtime.json")),runtimeIdentity);
	assert.equal(sha256(member(prefix+"component/model.json")),facts.model);assert.equal(hashBindingIr(ir),facts.binding);
	assert.deepEqual(model.bindingIr,ir);assert.equal(model.sourceIdentity.sourceTreeSha256,facts.tree);
	assert.deepEqual(installedNullPositions(ir),managedPositions);
	const native=ns.filter(p=>/\.so(?:\.\d+)*$/u.test(p));assert.ok(native.some(p=>p.endsWith("/libleanshared.so")) && native.some(p=>p.includes("/libcomponent_")));
	const hashes=Object.fromEntries(native.map(p=>[p,r.files[p].sha256]));
	const recorded=model.sourceIdentity.reviewedBindingIr??null;
	if(expectedReview)
	{
		assert.ok(recorded);assert.deepEqual([recorded.path,recorded.source,recorded.sourceSha256,recorded.semanticSha256],["reviewed.binding-ir.json",canonicalJson(expectedReview),sha256(canonicalJson(expectedReview)),hashBindingIr(expectedReview)]);
	}
	else assert.equal(recorded,null);
	const apis=ns.filter(p=>jvm?p.endsWith("/Api.class"):/^lib\/net8\.0\/[^/]+\.dll$/u.test(p));
	assert.deepEqual(apis,jvm?["org/leanbridge/host_null_demo/Api.class","org/leanbridge/host_null_demo/kotlin/Api.class"]:["lib/net8.0/"+r.assembly+".dll"]);
	return {packageReceipt: sha256(member(prefix+"package-receipt.json")),fileSet: sha256(canonicalJson(ns)),apis: Object.fromEntries(apis.map(p=>[p,sha256(member(p))])),runtime: hashes,positions: managedPositions,review: recorded?.sourceSha256??null};
}
/**
 * Bind the original before/after relocation observations to the source and the archive.
 *
 * @param o - Observation from a terminal candidate test.
 * @param group - Jvm or dotnet.
 * @param profile - Exact consumer language.
 * @param source - Original candidate caller SHA.
 * @param embedded - Independently re-opened archive facts.
 */
export function checkManagedNullObservation(o,group,profile,source,embedded)
{
	assert.ok(managedProfiles[group].includes(profile));assert.equal(o.profile,profile);
	assert.deepEqual([o.checks,o.offlineInstall,o.compilerFreePath,o.nestedOptionDistinct],[22,true,true,true]);
	assert.deepEqual(o.positions,managedPositions);
	assert.deepEqual(o.executions,[{checks: 22,relocated: false},{checks: 22,relocated: true}]);
	assert.equal(o.consumerSha256,source);assert.equal(o.receiptSha256,embedded.packageReceipt);
	assert.equal(o.packageFileSetSha256,embedded.fileSet);hash(o.interpreterSha256);
	for(const k of group==="jvm"?["classpathFilesSha256"]:["cacheFilesSha256","buildInputsSha256","deployedFilesSha256"]) hash(o[k]);
}
/**
 * Inspect both builds while unpacking only a single first-build handoff.
 *
 * @param options - Authenticated archive root, authoring route, immutable checkout and original logged comparison.
 * @param options.root - Extracted original upload.
 * @param options.cwd - Candidate checkout.
 * @param options.group - Hosted suite.
 * @param options.route - Selected author route.
 * @param options.comparison - Logged comparison digest.
 * @param options.reinstall - Optional separate clean-install client runner, never included in an inspection-only result.
 * @param options.named - Independently logged SHA-256s for both fixed-product component-only deployments.
 * @param [options.namedVerifier] - Verifier authenticated against the original hosted run.
 * @param options.captures - Build captures from the isolated compiler runs.
 */
export async function replayManagedNullRoute({root,cwd,group,route,comparison,reinstall,named,namedVerifier,captures})
{
	const candidate=captures?workshopPackageProduct:named?successorNpmProduct:corpusCandidate;if(captures)
	{assert.ok(named);assert.equal(namedVerifier,repairedNullVerifier);}
	const load=p=>import(pathToFileURL(join(cwd,p)).href),blob=p=>execFileSync("git",["show",candidate+":"+p],{cwd});
	const {nativeArtifactPaths}=await load("src/build/native-artifacts.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
	const {hostNullProjection,hostNullArities,hostNullReviewedIr}=await load("tests/helpers/host-null-fixture.mjs");
	const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
	const profiles=managedProfiles[group],jvm=group==="jvm",target=jvm?"maven":"nuget",pkgName=jvm?"org.leanbridge:host-null-demo":"HostNullDemo.Api";
	const review=hostNullReviewedIr(),inputs={},caller=p=>"tests/fixtures/host-null-consumers/"+p+"."+ext[p];
	const authorFiles=["HostNullDemo.lean","lakefile.toml","lean-toolchain","package.json"];
	for(const p of ["tests/"+group+"-host-null-contract.test.mjs","scripts/check-host-null-managed-ci.mjs","tests/helpers/host-null-managed-installed.mjs","tests/helpers/host-null-fixture.mjs",...profiles.map(caller),...authorFiles.map(f=>fixture+f)]) inputs[p]=sha256(blob(p));
	if(named)for(const p of ["tests/helpers/fin-container-edge-"+group+"-closure.mjs","tests/helpers/copied-fixture-install.mjs",...jvm?["tests/helpers/type-corpus-jvm-tools.mjs"]:[]])inputs[p]=sha256(blob(p));
	const c=await json(join(root,"comparison.json"));assert.equal(sha256(canonicalJson(c)),comparison);
	assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.group,c.route,c.profiles,c.inputs,c.builds.map(b=>b.pass)],[1,candidate,named?namedVerifier:managedVerifier,group,route,profiles,inputs,["first","second"]]);
	const config={schemaVersion: 1,modules: ["HostNullDemo"],hostProjections: [hostNullProjection],targets: {[target]: {name: pkgName,version: "1.0.0"}}};
	if(route==="ordinary") Object.assign(config,{exports: review.declarations.map(d=>d.source.declaration),arities: hostNullArities});
	const scratch=await mkdtemp(join(tmpdir(),"lb-managed-null-author-"));
	try
	{
		const author=join(scratch,"author");await mkdir(author);
		for(const n of authorFiles) await writeFile(join(author,n),blob(fixture+n));
		await writeFile(join(author,"lean-bridge.exports.json"),canonicalJson(config));
		if(route==="reviewed") await writeFile(join(author,"reviewed.binding-ir.json"),canonicalJson(review));
		const {sourceTreeSha256: tree}=await inspectLeanProject(author);
		const handoff=join(root,"first/handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
		const [pkg]=receipt.packages,[release]=receipt.profiles;assert.deepEqual([receipt.packages.length,receipt.profiles.length,receipt.source.treeSha256],[1,1,tree]);
		assert.deepEqual([pkg.target,pkg.ecosystem,pkg.role,pkg.name,pkg.version,pkg.requires,pkg.runtimeDelivery,pkg.profile],[target,target,"component",pkgName,"1.0.0",[],"embedded","native-library-v1"]);
		assert.equal(pkg.runtimeIdentity,release.runtimeIdentity);hash(release.runtimeIdentity);
		const artifactPaths=pkg.artifacts.map(a=>a.path),fileNames=["package-set-receipt.json","package-set-receipt.json.sha256",...artifactPaths].sort();
		assert.deepEqual(await nativeArtifactPaths(handoff),fileNames);
		const artifacts=Object.fromEntries(await Promise.all(fileNames.map(async n=>[n,await digest(join(handoff,n))])));
		assert.equal(pkg.artifacts.length,jvm?2:1);const archive=pkg.artifacts.filter(a=>a.path.endsWith(jvm?".jar":".nupkg"));assert.equal(archive.length,1);
		const file=join(handoff,archive[0].path),facts=c.builds[0].facts;assert.deepEqual(c.builds[1].facts,facts);
		assert.deepEqual(facts,{tree,binding: release.bindingIrSha256,model: facts.model,receipt: result.receiptSha256,artifacts});
		const embedded=await inspectManagedNull(group,file,facts,release.runtimeIdentity,route==="reviewed"?review:null),inventory=["comparison.json",...fileNames.map(n=>"first/handoff/"+n)],observations=[];
		const stock={},archiveSha512=named&&!jvm?createHash("sha512").update(await readFile(file)).digest("base64"):null;
		for(const b of c.builds)
		{
			if(captures)
			{
				const s=b.capture;assert.equal(sha256(canonicalJson(s)),captures[b.pass]);
				assert.deepEqual([s.route,s.tree,s.binding,s.model,s.receipt,s.runtime,s.config,s.review,s.cache,s.targets],
					[route,tree,facts.binding,facts.model,facts.receipt,release.runtimeIdentity,sha256(canonicalJson(config)),route==="reviewed"?sha256(canonicalJson(review)):null,{policy: "off",directory: null},[target]]);
				hash(s.author);hash(s.output);assert.notEqual(s.author,s.output);
			}
			const d=join(root,b.pass),r=await json(join(d,"report.json")),tap=await readFile(join(d,"run.tap")),v=await json(join(d,"verified.json"));
			assert.deepEqual([b.report,b.tap,b.originalCheck],[sha256(canonicalJson(r)),sha256(tap),sha256(canonicalJson(v))]);
			const title="installed "+(jvm?"Maven":"NuGet")+" HostNull preserves all absence states on both author routes",lines=tap.toString().split(/\r?\n/u);
			for(const x of ["ok 1 - "+title,"1..1","# pass 1","# fail 0","# skipped 0"]) assert.equal(lines.filter(s=>s===x).length,1,x);
			assert.deepEqual(v,{group,producerCommit: candidate,routes: ["ordinary","reviewed"],profiles,checks: 44*profiles.length,executions: 4*profiles.length});
			assert.deepEqual([r.producerCommit,r.group,r.route,r.profiles,r.sourceTreeSha256,r.modelSha256,r.bindingIrSha256,r.receiptSha256,r.packages],[candidate,group,route,profiles,tree,facts.model,facts.binding,facts.receipt,receipt.packages]);
			for(const k of ["sourceRemovedBeforeInstallation","installationHandoffRemovedBeforeRelocatedExecution","offlineInstall","compilerFreePath","relocatedInstallation"]) assert.equal(r[k],true,k);
			assert.deepEqual(await json(join(d,"configuration.json")),config);assert.deepEqual(await readFile(join(d,"HostNullDemo.lean")),blob(fixture+"HostNullDemo.lean"));
			assert.deepEqual(r.observations.map(o=>o.profile),profiles);
			const names=["configuration.json","HostNullDemo.lean","report.json","run.tap","verified.json"];
			if(named)
			{
				const receiptName=jvm?"named-maven.json":"named-nuget.json",proof=await json(join(d,receiptName));assert.deepEqual([b.named,sha256(canonicalJson(proof))],[named[b.pass],named[b.pass]]);
				if(jvm)
				{
					const {checkNullMavenDeployment}=await import("./successor-managed-null-maven.mjs");
					const [pom]=pkg.artifacts.filter(a=>a.path.endsWith(".pom"));checkNullMavenDeployment(proof,archive[0].sha256,pom.sha256,Object.fromEntries(profiles.map(p=>[p,inputs[caller(p)]])),embedded.apis);
				}
				else assert.equal(proof.resolved.archiveSha512,archiveSha512);
				names.push(receiptName);stock[b.pass]=proof;
			}
			for(const o of r.observations)
			{
				const f=o.profile+"/consumer."+ext[o.profile];names.push(f);const p=caller(o.profile);
				assert.deepEqual(await readFile(join(d,f)),blob(p));checkManagedNullObservation(o,group,o.profile,inputs[p],embedded);
			}
			inventory.push(...names.map(n=>b.pass+"/"+n));observations.push(r.observations);
		}
		assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
		await rm(author,{recursive: true});
		const local=reinstall?await reinstall({cwd,scratch,handoff,pkg,file,archive: archive[0].sha256,group,profiles,source: p=>blob(caller(p))}):null;
		return {route,comparison,inputs,facts,builds: c.builds.map(({pass,report,tap,originalCheck,...more})=>({pass,report,tap,originalCheck,...named?{named: more.named}:{},...captures?{capture: more.capture}:{}})),runtimeIdentity: release.runtimeIdentity,archive: archive[0].sha256,embedded,observations,local,...named?{stock,...jvm?{}:{archiveSha512}}:{}};
	}
	finally
	{await rm(scratch,{recursive: true});}
}
