/** @file Match installed Java/Kotlin/C# caller observations to exact independently opened JAR, POM and NuGet bytes. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {checkManagedSignatureResults,managedSignatureExt,managedSignatureTrees} from "./candidate-managed-specialization-clients.mjs";
import {specializedApplications} from "./candidate-specialization.mjs";

export const managedSignatureVerifier="f08f67205ac3972be5c1d909d21ebc9d56efe348";
export const managedSignatureTargets={maven: {name: "org.leanbridge:specialized",version: "1.0.0"},nuget: {name: "Specialized.Api",version: "1.0.0"}};
export const signatureManagedSources={client: h=>"tests/fixtures/specialization-consumers/"+h+"."+managedSignatureExt[h],boundary: h=>"scripts/fixtures/candidate-specializations/managed."+managedSignatureExt[h]};
const digest=v=>assert.match(v,/^[0-9a-f]{64}$/u),hash=o=>sha256(canonicalJson(o)),hosts=Object.keys(managedSignatureExt);
const lockedJvm={
	"org/jetbrains/kotlin/kotlin-stdlib/2.2.0/kotlin-stdlib-2.2.0.jar": "65d12d85a3b865c160db9147851712a64b10dadd68b22eea22a95bf8a8670dca"
	, "org/jetbrains/annotations/13.0/annotations-13.0.jar": "ace2a10dc8e2d5fd34925ecac03e4988b2c0f851650c94b8cef49ba1bd111478"
};
/**
 * Join original and supplementary callers to their restored package, deployed files and exact runtime output.
 *
 * @param host - Downstream profile.
 * @param t - Hosted checks and cleaned installation traces.
 * @param pkg - Independently read archive facts.
 * @param sources - Author and verifier Git source identities.
 */
export function checkManagedSignatureTrace(host,t,pkg,sources)
{
	checkManagedPackageTrace(host,t,pkg,"org/leanbridge/specialized/1.0.0/specialized-1.0.0.jar",[sources[signatureManagedSources.client(host)],sources[signatureManagedSources.boundary(host)]]);
	assert.equal(t.checks,checkManagedSignatureResults(host,t.observations.map(o=>[o.original,o.relocated])));
}
/**
 * Match the two compiled clients, dependency closure and installed runtime to the published artifact.
 *
 * @param host - Downstream runtime or language.
 * @param t - Recorded trial or its toolchain metadata.
 * @param pkg - Package record from the release receipt.
 * @param jarPath - Resolved Maven path of the release JAR.
 * @param sourceHashes - Expected application source digests.
 */
export function checkManagedPackageTrace(host,t,pkg,jarPath,sourceHashes)
{
	const jvm=host!=="dotnet";assert.ok(hosts.includes(host));assert.equal(t.archive,pkg.archive);
	if(jvm)assert.deepEqual(t.resolution,{pom: pkg.pom,resolved: {...lockedJvm,[jarPath]: pkg.archive}});else assert.equal(t.resolution,undefined);
	const obs=t.observations;assert.deepEqual(obs.map(o=>[o.id,o.source]),[["original",sourceHashes[0]],["boundary",sourceHashes[1]]]);
	const keys=jvm?["classpathFilesSha256"]:["cacheFilesSha256","buildInputsSha256","deployedFilesSha256"];
	for(const o of obs)
	{
		const c=o.closure;assert.deepEqual([c.receiptSha256,c.packageFileSetSha256],[pkg.manifest,pkg.fileSet]);for(const k of [...keys,"interpreterSha256"])digest(c[k]);
	}
	assert.equal(obs[0].closure.interpreterSha256,obs[1].closure.interpreterSha256);
	assert.notEqual(obs[0].closure[keys.at(-1)],obs[1].closure[keys.at(-1)]);
}
/**
 * The same package must contain the reviewed binding and the actual platform library; receipt filenames alone are insufficient.
 *
 * @param opts - Reconstructed model, original package handoff, authenticated report and matching hosted events.
 */
export async function replayManagedSignatureClients(opts)
{
	const {root,route,receipt,identity,sources,c,modelBytes,events}=opts,model=JSON.parse(modelBytes),contract=specializedApplications(model.bindingIr);
	assert.deepEqual(c.contract,contract);assert.equal(identity.sourceTree,managedSignatureTrees[route]);
	assert.deepEqual(c.unavailable,hosts.filter(h=>!Object.hasOwn(c.runs,h)));assert.equal(c.cohort,"managed");
	const packages=await inspectManagedHandoff({root,receipt,identity,modelBytes,settings: managedSignatureTargets,artifact: "specialized",namespace: "org/leanbridge/specialized"});
	for(const [h,t] of Object.entries(c.runs))
	{
		checkManagedSignatureTrace(h,t,packages[h==="dotnet"?"nuget":"maven"],sources);
		assert.equal(events.filter(s=>s===route+" "+h+" managed specialization clients "+hash(t)).length,1);
	}
	assert.match(c.tools.java,/22\.0\.2/u);assert.match(c.tools.javac,/22\.0\.2/u);assert.equal(c.tools.kotlin,"2.2.0");assert.ok(c.tools.dotnet.includes("8.0.424"));
	return {packages,rows: c.runs,tools: c.tools,contract,unavailable: c.unavailable};
}
/**
 * Open both native packages and bind every original archive member to the first build's exact model.
 *
 * @param options - Expected Maven and NuGet release identities.
 * @param options.root - Root directory for this isolated replay.
 * @param options.handoff - Release handoff for the downstream application.
 * @param options.receipt - Authenticated package receipt.
 * @param options.identity - Expected producer and application identity.
 * @param options.modelBytes - Original serialized binding model.
 * @param options.settings - Target configuration for the selected suite.
 * @param options.artifact - Published package or hosted upload under review.
 * @param options.namespace - Namespace for the generated component.
 * @param options.checkComponent - Validate the component against the retained identity.
 */
export async function inspectManagedHandoff({root,handoff,receipt,identity,modelBytes,settings,artifact,namespace,checkComponent})
{
	const packages=await readManagedPackages({root,handoff,receipt,identity,modelBytes,settings,artifact,namespace,checkComponent});
	assert.equal(packages.maven.runtime,packages.nuget.runtime);assert.equal(packages.maven.component,packages.nuget.component);
	return packages;
}
/**
 * Inspect a NuGet-only handoff without relaxing the paired Maven/NuGet checks above.
 *
 * @param root - Root directory for this isolated replay.
 * @param receipt - Authenticated package receipt.
 * @param identity - Expected producer and application identity.
 * @param modelBytes - Original serialized binding model.
 */
export async function inspectRecursiveNugetPackage(root,receipt,identity,modelBytes)
{
	const settings={nuget: {name: "Lean.Structured",version: "1.0.0"}};
	return (await readManagedPackages({root,receipt,identity,modelBytes,settings})).nuget;
}
/**
 * Inspect a NuGet entry after its complete, possibly multi-ecosystem handoff was authenticated.
 *
 * @param handoff - Release handoff for the downstream application.
 * @param entry - Package entry to inspect.
 * @param identity - Expected producer and application identity.
 * @param modelBytes - Original serialized binding model.
 * @param setting - Target package settings.
 */
export async function inspectNugetEntry(handoff,entry,identity,modelBytes,setting)
{
	assert.equal(entry.target,"nuget");
	return (await readManagedPackages({handoff,receipt: {packages: [entry]},identity,modelBytes,settings: {nuget: setting}})).nuget;
}
/**
 * Read the managed packages and verify the expected component and binding identities.
 *
 * @param options - Managed package locations, expected metadata and validation hooks.
 * @param options.root - Root directory for this isolated replay.
 * @param options.handoff - Release handoff for the downstream application.
 * @param options.receipt - Authenticated package receipt.
 * @param options.identity - Expected producer and application identity.
 * @param options.modelBytes - Original serialized binding model.
 * @param options.settings - Target configuration for the selected suite.
 * @param options.artifact - Published package or hosted upload under review.
 * @param options.namespace - Namespace for the generated component.
 * @param options.checkComponent - Validate the component against the retained identity.
 */
async function readManagedPackages({root,handoff=join(root,"handoff"),receipt,identity,modelBytes,settings,artifact,namespace,checkComponent})
{
	const packages={},model=JSON.parse(modelBytes);assert.deepEqual(receipt.packages.map(p=>p.target).sort(),Object.keys(settings).sort());
	for(const p of receipt.packages)
	{
		const target=p.target,jvm=target==="maven",prefix=jvm?"META-INF/lean-bridge/":"lean-bridge/",ext=jvm?".jar":".nupkg";
		assert.deepEqual([p.name,p.version,p.profile,p.role,p.ecosystem,p.runtimeDelivery,p.requires,p.artifacts.length],[settings[target].name,settings[target].version,"native-library-v1","component",target,"embedded",[],jvm?2:1]);
		const ar=p.artifacts.find(a=>a.path.endsWith(ext)),bytes=await readFile(join(handoff,ar.path));assert.deepEqual([bytes.length,sha256(bytes)],[ar.bytes,ar.sha256]);
		const files=readClosedPackageZip(bytes),member=k=>{assert.ok(files.has(k),k);return files.get(k);},inner=member(prefix+"package-receipt.json"),m=JSON.parse(inner);
		const names=[...files.keys()].sort();assert.deepEqual(names,[...Object.keys(m.files),prefix+"package-receipt.json"].sort());
		for(const [k,v] of Object.entries(m.files))
		{const b=member(k);assert.deepEqual(v,{bytes: b.length,sha256: sha256(b)});}
		assert.deepEqual([m.schemaVersion,m.kind,m.ecosystem,m.name,m.version,m.glibcMinimumVersion,m.bindingIrSha256,m.runtimeIdentity,m.sourceIdentity],[1,"lean-bridge-ordinary-"+target+"-package",target,p.name,p.version,"2.38",identity.binding,p.runtimeIdentity,model.sourceIdentity]);
		assert.deepEqual(member(prefix+"component/model.json"),modelBytes);assert.deepEqual(JSON.parse(member(prefix+"component/binding-ir.json")),model.bindingIr);assert.equal(sha256(member(prefix+"runtime.json")),p.runtimeIdentity);
		if(checkComponent)await checkComponent(member,prefix+"component/",target);
		const libs=jvm?prefix+"native/linux-x64/":"runtimes/linux-x64/native/",native=JSON.parse(member(prefix+"component/native-component.json"));
		const component=member(libs+native.library);assert.deepEqual(component.subarray(0,4),Buffer.from([127,69,76,70]));assert.equal(sha256(component),native.nativeLibrary.sha256);assert.ok(member(libs+"libleanshared.so").length);
		const facts={archive: ar.sha256,manifest: sha256(inner),fileSet: hash(names),runtime: p.runtimeIdentity,component: sha256(component)};
		if(jvm)
		{
			const pom=p.artifacts.find(a=>a.path.endsWith(".pom")),raw=member("META-INF/maven/org.leanbridge/"+artifact+"/pom.xml");assert.deepEqual(raw,await readFile(join(handoff,pom.path)));assert.equal(sha256(raw),pom.sha256);
			assert.match(raw.toString(),/<artifactId>kotlin-stdlib<\/artifactId><version>2\.2\.0<\/version>/u);facts.pom=pom.sha256;
			facts.api=Object.fromEntries(["/Api.class","/kotlin/Api.class"].map(s=>{const k=namespace+s;return [k,sha256(member(k))];}));
		}
		else
		{const dll="lib/net8.0/"+m.assembly+".dll";assert.deepEqual(member(dll).subarray(0,2),Buffer.from("MZ"));facts.api={[dll]: sha256(member(dll))};}
		packages[target]=facts;
	}
	return packages;
}
