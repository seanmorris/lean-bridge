/** @file Bind the original NuGet and Cargo consumers to their two build routes and observed positions. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {joinCallableCorpus} from "./candidate-callable-join.mjs";
import {nugetFixtures} from "./candidate-nuget-corpus.mjs";
import {rustFixtures} from "./candidate-rust-corpus.mjs";

const common={
	artifactProduct: "c601940973e36c37c08b118f29538180f435b2ae"
	, verifier: "d000a018ef914ca2c07e2a35fb11aef5163ffc6d"
	, workflow: "candidate-successor-system-corpus.yml"
	, requireSuccess: true
	, maxMiB: 450
	, execution: "Build twice and execute the original public consumers"
	, uploadStep: "Retain exact archives and both consumer reports"
};
const setup=["Check out the immutable successor","Prepare pinned producer and consumer tools"];
export const systemLanes={
	dotnet: {...common,run: 48928262373,job: 150483952206,only: "dotnet-corpus",tag: "unified-dotnet-corpus",title: "Installed successor NuGet corpus",setup: [...setup,"Select the pinned .NET 8 SDK"]}
	, rust: {...common,run: 48928259196,job: 150483942818,only: "rust-corpus",tag: "unified-rust-corpus",title: "Installed successor Cargo corpus",setup}
};
const valid=h=>assert.match(h,/^[a-f0-9]{64}$/u);
/**
 * Join only the sites inspected in the executed, source-bound public callers.
 * This projection alone does not authenticate a hosted run.
 *
 * @param profile - Target runtime (dotnet or rust).
 * @param r - Reconstructed results, original pass digests, caller inputs and observed IR scopes.
 */
export function systemPositions(profile,r)
{
	assert.ok(Object.hasOwn(systemLanes,profile));const clr=profile==="dotnet",fixtures=clr?nugetFixtures:rustFixtures,exact=new Map();
	for(const name of ["originals","inputs"])assert.deepEqual(Object.keys(r[name]).sort(),Object.keys(fixtures).sort());
	for(const [f,passes] of Object.entries(r.originals))
	{
		assert.deepEqual(Object.keys(passes).sort(),["first","second"]);
		for(const p of Object.values(passes))
		{
			for(const key of ["report","test","tap"])valid(p[key]);assert.equal(p.test,r.inputs[f].test);
		}
	}
	const validate=(row,f)=>{
		const [,name,negatives]=fixtures[f],s=r.inputs[f],v=row.facts;
		assert.equal(v.caller,s.caller);valid(v.caller);
		for(const key of ["bindingIr","model","receipt","runtime","sourceTree"])valid(row[key]);
		valid(row.archive.sha256);assert.ok(row.archive.bytes>0);
		assert.equal(row.archive.path,clr?"archives/Lean."+name+".1.0.0.nupkg":"archives/"+name+"-1.0.0.crate");
		if(clr)
		{
			assert.deepEqual([v.sdk,v.runtime,v.fxr],["8.0.424","8.0.30","8.0.30"]);
			assert.ok(v.checks>10000);assert.equal(v.negatives.length,negatives);
			if(f==="structured-callables")
			{valid(s.values);valid(s.example);assert.deepEqual([v.values,v.example],[s.values,s.example]);}
		}
		else
		{
			for(const h of [row.vendor,row.lock,row.inner])valid(h);
			assert.ok(v.checks>=100);assert.equal(v.sourceFreeChecks,v.checks);assert.equal(v.rejected.length,negatives);
			valid(s.fault);assert.equal(v.faultSourceSha256,s.fault);assert.equal(v.faultTests,f==="compounds"?2:1);
			if(f==="structured-callables")
			{valid(s.example);assert.equal(v.documentedSourceSha256,s.example);}
		}
	};
	joinCallableCorpus(exact,r,{profile,prefix: profile,unitCompared: !clr,validate});
	return [...exact.keys()].sort();
}

/**
 * A frozen result, a different job or a failing build cannot become successor credit.
 *
 * @param profile - Requested host.
 * @param r - Compact, independently replayed hosted receipt.
 */
export function systemCorpusClaims(profile,r)
{
	assert.ok(Object.hasOwn(systemLanes,profile));const l=systemLanes[profile],h=r.hosted;
	assert.deepEqual([r.scope,r.profile,r.product,r.verifier,h.run,h.job,h.attempt],["successor-installed-system-corpus",profile,l.artifactProduct,l.verifier,l.run,l.job,1]);
	assert.match(h.digest,/^sha256:[0-9a-f]{64}$/u);valid(h.log);assert.ok(h.id>0&&h.bytes>0&&h.bytes<=l.maxMiB*1024**2);
	assert.equal(r.comparison,sha256(canonicalJson({candidate: r.product,verifier: r.verifier,results: r.results,failures: []})));
	return systemPositions(profile,r);
}
