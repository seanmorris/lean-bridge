/** @file Bind the real NuGet recursive consumer, its alias control and its SDK-free deployment to both author routes. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {portableRecursiveContract} from "./candidate-portable-recursive.mjs";
import {assertDotnetRecursiveProbes} from "../../tests/helpers/dotnet-recursive-callable-faults.mjs";
export const nugetRecursiveRoutes=["ordinary-source","reviewed-ir"];
const hash=v=>sha256(canonicalJson(v)),hex=h=>assert.match(h,/^[a-f0-9]{64}$/u),sources="tests/fixtures/structured-callable-consumers/";
/**
 * Locate recursive fields in the generated C# API.
 *
 * @param ir - Public binding IR for this author route.
 * @param get - Read the named input from the candidate.
 */
export function dotnetRecursiveSites(ir,get)
{
	const contract=portableRecursiveContract(ir),original=get(sources+"dotnet-recursive-installed.cs").toString(),cases=get(sources+"dotnet-recursive.cs").toString();
	for(const term of ["Check(value.Equals(tree))","Check(!ReferenceEquals(value, tree))","Check(copied.Equals(tree))","Api.CallRecursive(cycle, value => value)","Check(ReferenceEquals(marker, error))","Api.CallNestedAlias(payload, alias.Invoke)"])assert.ok(original.includes(term),term);
	for(const term of ["Api.CallRecursive(outer, inner => inner)","Api.CallNestedAlias(StructuredValues.Record(seed), alias.Invoke)","Api.CallNestedPlain(StructuredValues.Record(seed), plain.Invoke)","Invalid(deep);","Invalid(cycle);"])assert.ok(cases.includes(term),term);
	return {contract,public: sha256(original),recursive: sha256(cases),values: sha256(get(sources+"dotnet-values.cs"))};
}
/**
 * Validate the recursive application results for one author route.
 *
 * @param r - Installation evidence for the selected release.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param ctx - Verification context for this author route.
 */
export function dotnetRecursiveReports(r,route,ctx)
{
	const {pkg,model,receipt,sites,docs}=ctx,a=pkg.artifacts[0],inner=r.installedReceipt;
	assert.ok(nugetRecursiveRoutes.includes(route));assert.deepEqual([r.path,r.profile,r.exports,r.signatures,r.mixed],[route,"dotnet",33,18,null]);
	for(const k of ["freshAuthor","nugetOnly","onlyPreparedDependency","emptyNuGetCache","producerRemovedBeforeInstall","handoffRemoved","installedUnchanged","sdkFree","relocated"])assert.equal(r[k],true,k);
	assert.deepEqual(r.packages,[pkg]);assert.equal(r.handoffSha256,receipt);assert.deepEqual(r.archive,a);
	assert.deepEqual([inner.name,inner.version,inner.assembly,inner.glibcMinimumVersion,inner.runtimeIdentity,inner.bindingIrSha256],[pkg.name,pkg.version,"LeanBridge.Structured","2.38",pkg.runtimeIdentity,model.bindingIrSha256]);
	assert.deepEqual(inner.sourceIdentity,model.sourceIdentity);assert.equal(r.bindingIrSha256,model.bindingIrSha256);
	assert.equal(r.installedFiles["lean.structured.1.0.0.nupkg"],a.sha256);assert.equal(r.installedFiles["lean-bridge/package-receipt.json"],hash(inner));
	const assembly="lib/net8.0/LeanBridge.Structured.dll",dll=inner.files[assembly].sha256,files=r.deployedFiles;
	assert.equal(r.installedFiles[assembly],dll);assert.equal(files["LeanBridge.Structured.dll"],dll);assert.equal(r.originalRecursive.originalAssemblySha256,dll);assert.equal(r.probes.installedAssemblySha256,dll);
	const libraries=Object.keys(files).filter(p=>p.endsWith(".so")).sort();assert.equal(libraries.length,4);
	assert.deepEqual(r.tamperChecks.map(x=>x.target).sort(),libraries);
	for(const {target,cold,tampered} of r.tamperChecks)
	{assert.match(target,/^runtimes\/linux-x64\/native\/lib\w+\.so$/u);assert.equal(files[target],inner.files[target].sha256);
		assert.deepEqual([cold,tampered],[{mode: "cold",checks: 5},{mode: "tampered",checks: 3}]);}
	assert.deepEqual(r.public,{checks: 15,mode: "public"});assert.equal(r.acyclic.checks,274237);assertDotnetRecursiveProbes(r.probes);
	const o=r.originalRecursive;assert.deepEqual([o.sdkFree,o.sourceFree,o.relocated,o.example],[true,true,true,"20\n19\n20\n"]);
	assert.equal(o.recursive.nesting,64);assert.ok(o.recursive.checks>8000);assert.deepEqual([o.lifetimes.capacity,o.lifetimes.identities,o.lifetimes.finalized],[4096,0,true]);
	assert.deepEqual([o.sourceHashes["RecursiveCases.cs"],o.sourceHashes["StructuredValues.cs"],o.sourceHashes["Example.cs"]],[sites.recursive,sites.values,sha256(docs.consumer)]);
	assert.deepEqual(r.documentation,{authorSha256: sha256(docs.author),configurationSha256: sha256(docs.configuration),consumerSha256: sha256(docs.consumer)});
	for(const h of [r.layoutSha256,dll,files["Consumer.dll"],o.deployment["Consumer.dll"],r.probes.recursiveTypes.assemblySha256])hex(h);
	const negative=r.probes.recursiveTypes.rejected.map(x=>({name: x.name,source: x.sourceSha256,codes: x.codes}));assert.equal(negative.length,10);
	assert.deepEqual(negative.filter(s=>s.name==="nested-alias-callback").map(s=>s.codes),[["CS0029","CS1662"]]);
	return {archive: a.sha256,receipt,tree: model.sourceIdentity.sourceTreeSha256,model: hash(model),binding: model.bindingIrSha256,sites,assembly: dll,inner: hash(inner),libraries: Object.fromEntries(libraries.map(k=>[k,files[k]])),original: r.public,recursive: o.recursive,lifetimes: o.lifetimes,negative,doc: r.documentation};
}
