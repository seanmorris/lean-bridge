/** @file Qualify only concrete generic, implicit and instance selections from the original native packages. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {inspectLeanProject} from "../../src/analyze/lean-project.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readOwnedPerlCallbackVariantTar as openTar} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import {specializationFixture,specializationSelection} from "./candidate-specialization.mjs";
import {nativeSpecializationProbes} from "./candidate-native-specialization-probes.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkSpecializationBuilds,repairedSpecializationVerifier} from "./repaired-specialization-builds.mjs";
import {finLanguages} from "./candidate-language-fin.mjs";
import {portableSignatureSourceSet} from "./candidate-specialization-portable.mjs";
import {portableSignatureVerifier,replayPortableSignatureClients,signaturePortableSources} from "./candidate-portable-specialization-replay.mjs";
import {managedSignatureExt,managedSignatureSources} from "./candidate-managed-specialization-clients.mjs";
import {managedSignatureTargets,managedSignatureVerifier,replayManagedSignatureClients,signatureManagedSources} from "./candidate-managed-specialization-replay.mjs";

export const nativeSignatureVerifier="c4e6a803173565b79580cec16e1cbc33c9795755";
export const nativeSignatureRoutes=["ordinary-source","reviewed-ir"];
const hosts=["c","cpp"],counts={c: 2016,cpp: 2011},hash=x=>assert.match(x,/^[a-f0-9]{64}$/u);
const fixtureFiles=["Specialized.lean","lakefile.toml","lean-toolchain","package.json"];
const caller=h=>"tests/fixtures/specialization-consumers/"+h+"."+h;
const exactly=(events,s)=>assert.equal(events.filter(x=>x===s).length,1,s);

/**
 * Tie the positive, boundary, disposal-free public calls to two distinct library locations.
 *
 * @param h - C or C++.
 * @param trace - Original native loader trace.
 * @param expected - Digests independently derived from the archive and public caller.
 */
export function checkNativeSignatureTrace(h,trace,expected)
{
	assert.ok(hosts.includes(h));for(const key of ["archive","source","runtime","binding","manifest","fileSet","header"]) assert.equal(trace[key],expected[key],key);
	assert.deepEqual([trace.profile,trace.runpath,trace.compilerFreeExecution],[h,"$ORIGIN/lib",true]);
	hash(trace.executable);hash(trace.compiler.sha256);assert.match(trace.compiler.version,/^\d+(?:\.\d+)+$/u);
	assert.deepEqual(trace.runs.map(x=>x.relocated),[false,true]);const [{libraries}]=trace.runs;
	assert.ok(libraries.includes("libleanshared.so") && libraries.some(x=>["libspecialized_gmp.so","libspecialized.so"].includes(x)));
	assert.deepEqual(libraries,[...new Set(libraries)].sort());
	for(const run of trace.runs) assert.deepEqual([run.stdout,run.libraries],["specialization-ok:"+counts[h]+"\n",libraries]);
}

const inspectArchive=async({root,route,h,pkg,obs,modelBytes,binding,source,blob,scratch})=>{
	const [a]=pkg.artifacts,tar=await readFile(join(root,"handoff",a.path));assert.equal(sha256(tar),a.sha256);
	const base="specialized-1.0.0-"+h;assert.equal(a.path,"archives/"+base+".tar.gz");assert.equal(tar.length,a.bytes);
	const files=openTar(tar,base),manifest=files.get("lean-bridge-package.json"),m=JSON.parse(manifest),embedded=p=>files.get("share/lean-bridge/"+p);
	assert.deepEqual([...files.keys()].sort(),[...Object.keys(m.files),"lean-bridge-package.json"].sort());
	for(const [p,f] of Object.entries(m.files))
	{const b=files.get(p);assert.deepEqual({sha256: sha256(b),bytes: b.length},f);}
	assert.deepEqual([m.ecosystem,m.bindingIrSha256,m.runtimeIdentity],[h,binding,pkg.runtimeIdentity]);
	assert.deepEqual(embedded("component/model.json"),modelBytes);assert.deepEqual(JSON.parse(embedded("component/binding-ir.json")),JSON.parse(modelBytes).bindingIr);
	assert.equal(sha256(embedded("runtime.json")),m.runtimeIdentity);
	for(const [p,k] of [["component/native-component.json","componentReceiptSha256"],["native-c-adapter.json","adapterReceiptSha256"]])
		assert.equal(sha256(canonicalJson(JSON.parse(embedded(p)))),m[k]);
	const bytes=await readFile(join(root,h+"-caller."+h));assert.deepEqual(bytes,blob(caller(h)));
	const traceBytes=await readFile(join(root,h+"-relocation.json")),trace=JSON.parse(traceBytes);assert.equal(traceBytes.toString(),canonicalJson(trace));
	const include=join(scratch,h);await mkdir(include);
	for(const [p,b] of files) if(p.startsWith("include/"))
	{
		const file=join(include,p.slice(8));await mkdir(dirname(file),{recursive: true});await writeFile(file,b,{flag: "wx"});
	}
	const header=sha256(files.get("include/specialized."+(h==="cpp"?"hpp":"h")));
	const expected={source,archive: a.sha256,binding,runtime: m.runtimeIdentity,header,manifest: sha256(manifest),fileSet: sha256(canonicalJson(m.files))};
	checkNativeSignatureTrace(h,trace,expected);for(const lib of trace.runs[0].libraries) assert.ok(files.has("lib/"+lib));
	assert.deepEqual([obs.checks,obs.consumerSha256,obs.offlineInstall,obs.compilerFreePath],[counts[h],source,true,true]);
	const probes=await nativeSpecializationProbes(h,include,process.env.LEAN_BRIDGE_NATIVE_REPLAY_BOOST_INCLUDE);
	assert.deepEqual(obs.probes,probes);assert.equal(probes.header,header);
	return {host: h,route,...expected,probes,checks: obs.checks,trace: sha256(traceBytes),compiler: trace.compiler,executable: trace.executable};
};

/**
 * Reconstruct the original project, tie both independent builds to the archive, and check each host.
 *
 * @param root - Authenticated original ZIP contents for this author route.
 * @param route - Ordinary or reviewed source.
 * @param blob - Original candidate Git blob reader.
 * @param events - Authenticated first-attempt job output.
 * @param verifierBlob - Optional pinned verifier source reader for the portable cohort.
 * @param cohort - Package family whose sources and uploads must agree.
 * @param product - Exact checkout whose immutable author and public caller sources were inspected.
 */
export async function replayNativeSignatureRoute(root,route,blob,events,verifierBlob,cohort=verifierBlob?"portable":"c-family",product=corpusCandidate)
{
	assert.ok(nativeSignatureRoutes.includes(route));const scratch=await mkdtemp(join(tmpdir(),"lb-native-signature-check-"));
	try
	{
		const raw=await readFile(join(root,"comparison.json")),c=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(c));
		const portable=cohort==="portable",managed=cohort==="managed",split=portable || managed;assert.ok(split || cohort==="c-family");assert.equal(Boolean(verifierBlob),split);
		const profiles=managed?Object.keys(managedSignatureExt):portable?Object.keys(finLanguages):hosts,targets=managed?Object.keys(managedSignatureTargets):profiles.map(h=>portable?finLanguages[h].target:h);
		assert.ok([workshopPackageProduct,corpusCandidate].includes(product));const repair=product===workshopPackageProduct;
		if(repair)assert.ok(split);
		assert.deepEqual([c.candidate,c.verifier,c.route],[product,repair?repairedSpecializationVerifier:managed?managedSignatureVerifier:portable?portableSignatureVerifier:nativeSignatureVerifier,route]);exactly(events,route+" candidate native specialization receipt "+sha256(raw));
		const config=specializationSelection(route),cfg={...config.configuration,targets: managed?managedSignatureTargets:Object.fromEntries(targets.map(h=>[h,{name: "specialized",version: "1.0.0"}]))};
		const project=join(scratch,"author"),sources={};await mkdir(project);
		for(const name of fixtureFiles)
		{const p=specializationFixture+"/"+name,b=blob(p);sources[p]=sha256(b);await writeFile(join(project,name),b,{flag: "wx"});}
		for(const h of profiles)
		{
			const clients=managed?signatureManagedSources:signaturePortableSources,file=split?clients.client(h):caller(h);sources[file]=sha256(blob(file));
			if(split)
			{const b=clients.boundary(h);sources[b]=sha256(verifierBlob(b));}
		}
		if(portable)assert.equal(sha256(canonicalJson(sources)),portableSignatureSourceSet);assert.deepEqual(sources,c.sources);
		if(managed)assert.equal(sha256(canonicalJson(sources)),managedSignatureSources);
		for(const [file,data] of [["lean-bridge.exports.json",cfg],...config.reviewed?[["api.binding-ir.json",config.expected]]:[]])
		{const b=await readFile(join(root,file));assert.equal(b.toString(),canonicalJson(data));await writeFile(join(project,file),b,{flag: "wx"});}
		const {sourceTreeSha256: sourceTree,configurationRecord}=await inspectLeanProject(project);
		const modelBytes=await readFile(join(root,"model.json")),model=JSON.parse(modelBytes),binding=hashBindingIr(model.bindingIr);
		assert.deepEqual([model.sourceIdentity.sourceTreeSha256,model.bindingIrSha256],[sourceTree,binding]);assert.equal(reviewedContractDifference(config.expected,model.bindingIr),null);
		const review=model.sourceIdentity.reviewedBindingIr;assert.equal(Boolean(review),config.reviewed);
		if(review) assert.deepEqual([review.path,review.sourceSha256],["api.binding-ir.json",sha256(canonicalJson(config.expected))]);
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"handoff/package-set-receipt.json")});
		assert.equal(receipt.source.treeSha256,sourceTree);assert.deepEqual(Object.keys(c.runs).sort(),profiles.filter(h=>!split || !c.unavailable.includes(h)).sort());assert.deepEqual(receipt.packages.map(p=>p.target).sort(),targets.sort());
		const identity={receipt: result.receiptSha256,sourceTree,binding,model: sha256(modelBytes),archives: receipt.packages.flatMap(p=>p.artifacts)};
		assert.deepEqual(c.builds,[identity,identity]);for(const pass of ["first","second"]) exactly(events,route+" "+pass+" verified native handoff "+identity.receipt);
		if(repair)
		{
			assert.deepEqual(c.unavailable,[]);assert.equal(receipt.profiles.length,1);
			checkSpecializationBuilds(cohort,route,c.captures,identity,{config: configurationRecord.sourceSha256,configuration: configurationRecord.sha256,runtime: receipt.profiles[0].runtimeIdentity,review: review?.sourceSha256??null});
			exactly(events,route+" observed specialization author builds "+sha256(canonicalJson(c.captures)));
		}
		const routeHeader={route,comparison: sha256(raw),sources,...identity,...repair?{captures: c.captures}:{}};
		if(portable)return {...routeHeader,...await replayPortableSignatureClients({root,route,receipt,identity,sources,c,modelBytes,events})};
		if(managed)return {...routeHeader,...await replayManagedSignatureClients({root,route,receipt,identity,sources,c,modelBytes,events})};
		const rows=[];for(const h of hosts)
		{
			exactly(events,route+" "+h+" source-free and relocated checks "+counts[h]);
			const pkg=receipt.packages.find(p=>p.target===h);assert.deepEqual([pkg.ecosystem,pkg.name,pkg.version,pkg.profile,pkg.role,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length],[h,"specialized","1.0.0","native-library-v1","component","embedded",[],1]);
			rows.push(await inspectArchive({root,route,h,pkg,obs: c.runs[h],modelBytes,binding,source: sources[caller(h)],blob,scratch}));
		}
		return {route,comparison: sha256(raw),sources,...identity,rows};
	}
	finally
	{await rm(scratch,{recursive: true});}
}
