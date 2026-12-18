/** @file Reopen both builds and require the installed JS and typed callers to exercise the same named fields. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkCorpusBuild,corpusCandidate,fieldPackages,successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {npmContractArchive,npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {checkFieldCalls,checkJsFieldComparisons,npmFieldCallers} from "./candidate-npm-field-positions.mjs";
import {runDependentConsumers} from "./candidate-dependent-install.mjs";
import {replayNamedSignatureConsumers} from "./successor-npm-signature-replay.mjs";

// These TypeScript callers are verifier inputs, not part of the product being qualified.
const typedSources={lists: "4f2e7aa295259f1e8b644304c2da734cd4a67589c0d15587355f7df6f4ed0b2b",compounds: "95495bc322ebe48394fead20044d547ebfce1ce41aeb9c49e4b18d2f3873a567",aliases: "464259edb11f2073cd238410ee0e7d2c7bb58a83a5c8e6343d949052fc02ae82",variants: "6bada00fb8a4a8e10b9f83222b13011bb38d57c29651f5ff3460cae258784351",recursive: "da0986d4954f4f29db35e6b376ec611cb59853e1af4d32735b63d66038bff5d8"};
export const frozenFieldVerifier="9bb9be3084e9d1a17c8a6597a2133af660360ed1";
/**
 * A field job builds exactly one selected package; the older five-package run is only a diagnostic.
 *
 * @param comparison - Original comparison beside the two builds.
 * @param options - Independently supplied suite, verifier, builds and diagnostic mode.
 * @param options.pkg - Expected package name.
 * @param options.verifier - Reviewed workflow commit.
 * @param options.builds - Both route summaries recovered from independently rebuilt packages.
 * @param options.frozen - Allow the historical five-suite control, without successor credit.
 * @param options.repair - Select the repaired product's own two builds.
 */
export function checkFieldBuilds(comparison,{pkg,verifier,builds,frozen=false,repair=false})
{
	assert.ok(Object.hasOwn(fieldPackages,pkg));assert.match(verifier,/^[0-9a-f]{40}$/u);
	assert.deepEqual(comparison.failures,[]);
	assert.ok(!(frozen&&repair));assert.deepEqual([comparison.candidate,comparison.verifier],[frozen?corpusCandidate:repair?workshopPackageProduct:successorNpmProduct,verifier]);
	if(frozen)
	{assert.equal(verifier,frozenFieldVerifier);assert.deepEqual(Object.keys(comparison.results).sort(),Object.keys(fieldPackages).sort());}
	else assert.deepEqual(Object.keys(comparison.results),[pkg]);
	assert.deepEqual(comparison.results[pkg],builds);
}
/**
 * Match the original public caller to the product and the independent TypeScript caller to the verifier.
 *
 * @param pkg - Independently selected field suite.
 * @param blob - Read a file from the exact product commit.
 */
export async function npmFieldInputs(pkg,blob)
{
	assert.ok(Object.hasOwn(fieldPackages,pkg));const mod=pkg[0].toUpperCase()+pkg.slice(1);
	const fixture=p=>blob("tests/fixtures/"+p);
	const original=fixture(npmFieldCallers[pkg]+"-consumers/npm.mjs").toString("utf8");checkJsFieldComparisons(pkg,original);
	assert.ok(original.includes("export const check"+mod+" = api =>"));
	const fixtures=new URL("../../tests/fixtures/candidate-npm-consumers/",import.meta.url);
	const typed=sha256(await readFile(new URL(pkg+".ts",fixtures))),helper=sha256(await readFile(new URL("field-check.ts",fixtures)));
	assert.deepEqual([typed,helper],[typedSources[pkg],"3bf9a189c5077a09887ad9c87e0dca22f362cd520a66c3ae5cb1863c07576609"]);
	return {original,sources: {caller: sha256(original),author: sha256(fixture("onboarding/npm-"+pkg+"/"+mod+".lean")),typed,helper}};
}
/**
 * Recompute the source binding, public record metadata, compiler-free calls, dependency graphs and relocations.
 * In replay mode the independently rerun Node/TS and locked React installs must match the hosted results.
 *
 * @param options - Authenticated per-suite directory, source identities, original product helpers and package lock.
 * @param options.folder - Root of the independently selected suite upload.
 * @param options.pkg - Public npm package being checked.
 * @param options.load - Import a runtime helper from the fixed product.
 * @param options.lock - Product lockfile for verifying the React dependency graph.
 * @param options.inputs - Verified author, JavaScript and strict TypeScript source identities.
 * @param options.verifier - Commit that produced the upload.
 * @param options.frozen - Diagnostic mode; it cannot produce a successor receipt.
 * @param options.repair - Require the same suite on the repaired release, never on a historical control.
 * @param hosted - Existing hosted by-name results for independent replay, absent when first exercising the hosts.
 */
export async function inspectNpmFieldSuite({folder,pkg,load,lock,inputs,verifier,frozen=false,repair=false},hosted)
{
	const hash=x=>sha256(canonicalJson(x)),originals={},rows=[],{original,sources}=inputs;
	if(frozen)assert.equal(hosted,undefined);
	let builds,report;
	for(const pass of ["first","second"])
	{
		const dir=join(folder,pkg,pass),raw=await readFile(join(dir,"npm/report.json"));
		const checked=await checkCorpusBuild(dir,pkg),o=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(o));
		const files=["run.tap","npm/report.json"];
		for(const {path,receipt} of o.runs)
			for(const f of ["component-package-receipt.json","verify-component-package-receipt.mjs",receipt.package.archive,receipt.runtime.archive])
				files.push("npm/"+path+"/"+f);
		assert.deepEqual(await nativeArtifactPaths(dir),files.sort());
		if(builds)
		{assert.deepEqual(checked,builds);assert.deepEqual(o,report);}else
		{builds=checked;report=o;}
		originals[pass]={tap: sha256(await readFile(join(dir,"run.tap"))),report: sha256(raw)};
	}
	const summary=await readFile(join(folder,"comparison.json")),comparison=JSON.parse(summary);
	assert.equal(summary.toString(),canonicalJson(comparison));checkFieldBuilds(comparison,{pkg,verifier,builds,frozen,repair});
	const seen=new Set(),calls={};
	for(const [i,b] of builds.entries())
	{
		assert.deepEqual([b.sourceSha256,b.consumerSha256],[sources.author,sources.caller]);
		const handoff=join(folder,pkg,"first/npm",b.path),facts=await npmContractArchive(handoff,pkg,original,b.path);
		assert.deepEqual([facts.component,facts.runtime,facts.receipt],[b.component,b.runtime,b.receipt]);
		const scratch=await mkdtemp(join(tmpdir(),"lb-npm-field-"));
		try
		{
			const opts={scratch,handoff,load,route: b.path,facts,lock,fieldOutcome: b.result,contractSuite: pkg,contractCaller: original};
			const r=hosted?await replayNamedSignatureConsumers(opts,hosted.calls[b.path]):await runDependentConsumers(opts);
			const js=r.profiles["node-javascript"],ts=r.profiles["node-typescript"];
			assert.equal(r.original,sources.caller);assert.deepEqual(js.observation,b.result);
			assert.deepEqual([ts.sourceSha256,ts.helper,ts.component,ts.runtime,ts.declarationsSha256],[sources.typed,sources.helper,b.component,b.runtime,facts.declarations]);
			checkFieldCalls(pkg,ts.result);assert.deepEqual(ts.result.map(f=>[f.field,f.method,f.shape]),facts.positions.map(f=>[f.field,f.method,f.shape]));
			assert.deepEqual(Object.keys(r.profiles).sort(),[...npmContractProfiles].sort());
			for(const {shape} of facts.positions)for(const profile of npmContractProfiles)seen.add([profile,shape,b.path,"field"].join("/"));
			const originalBrowsers=report.runs[i].browsers;
			for(const profile of ["browser-javascript","browser-worker","browser-react"])
				for(const p of r.profiles[profile].phases)
				{
					const old=originalBrowsers.find(x=>x.engine===p.engine);assert.ok(old);
					const realm={"browser-javascript": "page","browser-worker": "worker","browser-react": "react"}[profile];
					assert.deepEqual([p.observation.results,p.observation.hostVersion],[old.result[realm],old.version]);
				}
			calls[b.path]=r;rows.push({path: b.path,facts,result: b.result});
		}
		finally
		{await rm(scratch,{recursive: true});}
	}
	assert.deepEqual(rows.map(r=>r.path),["ordinary-source","reviewed-ir"]);
	assert.deepEqual(rows[0].facts.positions,rows[1].facts.positions);
	assert.deepEqual(rows[0].result,rows[1].result);
	const verified={schemaVersion: 1,scope: frozen?"historical-diagnostic-not-successor-evidence":"component-only-installed-npm-fields",candidate: comparison.candidate,verifier,pkg,sources,comparison: hash(comparison),originals,rows,calls,positions: [...seen].sort()};
	if(hosted)assert.deepEqual(verified,hosted);
	return verified;
}
