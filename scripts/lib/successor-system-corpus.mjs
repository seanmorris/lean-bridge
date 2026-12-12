/** @file Bind the original NuGet and Cargo consumers to their two build routes and observed positions. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {joinCallableCorpus} from "./candidate-callable-join.mjs";
import {nugetFixtures} from "./candidate-nuget-corpus.mjs";
import {rustFixtures} from "./candidate-rust-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {compareCargoInstalls} from "./repaired-cargo-corpus.mjs";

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
 * Select only the immutable repaired NuGet producer; the Actions verifier authenticates its tag and job.
 *
 * @param run - Original Actions workflow run.
 * @param job - Single repaired C# producer job.
 */
export const repairedNugetLane=(run,job)=>{
	assert.deepEqual([run,job],[48966660540,150607863939],"Expected the first repaired NuGet producer");
	return {...systemLanes.dotnet,artifactProduct: workshopPackageProduct,verifier: "4937567bcbae0e06cc8ffcd2a0b04d5fe2ba730a",run,job,tag: "repaired-dotnet-corpus",title: "Install repaired C# corpus by NuGet package name"};
};
/**
 * Pin the actual immutable job that installed all three repaired crates by registry name.
 *
 * @param run - Original Actions run.
 * @param job - Single Rust job in that run.
 */
export const repairedCargoLane=(run,job)=>{
	assert.deepEqual([run,job],[48968399790,150613361850],"Expected the first repaired Cargo producer");
	return {...systemLanes.rust,artifactProduct: workshopPackageProduct,verifier: "eab60cc4622034662d240e7476030c020f847322",run,job,tag: "repaired-rust-corpus",title: "Install repaired Rust corpus by registry name"};
};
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
 * @param [l] - Selected original producer; repaired NuGet and Cargo jobs have separate pinned identities.
 */
export function systemCorpusClaims(profile,r,l=systemLanes[profile])
{
	assert.ok(Object.hasOwn(systemLanes,profile));const h=r.hosted,repair=l.artifactProduct===workshopPackageProduct;
	if(repair&&profile==="rust")
	{
		assert.deepEqual(l,repairedCargoLane(h.run,h.job));
		for(const block of [r.installs,r.named,r.namedDigests])assert.deepEqual(Object.keys(block).sort(),Object.keys(rustFixtures).sort());
		for(const [f,rows] of Object.entries(r.results))
		{
			assert.equal(sha256(canonicalJson(r.named[f])),r.namedDigests[f]);
			for(const block of [r.installs[f],r.named[f]])assert.deepEqual(Object.keys(block).sort(),["ordinary-source","reviewed-ir"]);
			for(const row of rows)compareCargoInstalls(f,row,r.named[f][row.path],r.installs[f][row.path]);
		}
	}
	else if(repair)
	{
		assert.equal(profile,"dotnet");assert.deepEqual(l,repairedNugetLane(h.run,h.job));
		assert.deepEqual(Object.keys(r.installs).sort(),Object.keys(nugetFixtures).sort());
		for(const [f,rows] of Object.entries(r.results))
		{
			assert.deepEqual(Object.keys(r.installs[f]).sort(),["ordinary-source","reviewed-ir"]);
			for(const row of rows)
			{
				const v=r.installs[f][row.path],slug=nugetFixtures[f][1];
				assert.deepEqual(v.direct,["Lean."+slug+"/1.0.0"]);
				assert.deepEqual([v.archive,v.assembly,v.receipt],[row.archive.sha256,row.facts.assembly,row.facts.inner]);
				assert.match(v.nugetSha512,/^[A-Za-z0-9+/]{86}==$/u);
				const shared="runtimes/linux-x64/native/lib";
				for(const name of ["leanshared","lean_bridge_native",slug.toLowerCase()])valid(v.native[shared+name+".so"]);
				assert.ok(Object.keys(v.native).some(k=>/^runtimes\/linux-x64\/native\/libcomponent_[a-f0-9]+\.so$/u.test(k)));
				for(const [k,hash] of Object.entries(v.native))
				{assert.match(k,/^runtimes\/linux-x64\/native\/lib[a-z0-9_]+\.so$/u);valid(hash);}
			}
		}
	}
	else assert.deepEqual(l,systemLanes[profile]);
	const scope=repair?(profile==="rust"?"repaired-installed-cargo-corpus":"repaired-installed-nuget-corpus"):"successor-installed-system-corpus";
	assert.deepEqual([r.scope,r.profile,r.product,r.verifier,h.run,h.job,h.attempt],[scope,profile,l.artifactProduct,l.verifier,l.run,l.job,1]);
	assert.match(h.digest,/^sha256:[0-9a-f]{64}$/u);valid(h.log);assert.ok(h.id>0&&h.bytes>0&&h.bytes<=l.maxMiB*1024**2);
	assert.equal(r.comparison,sha256(canonicalJson({candidate: r.product,verifier: r.verifier,results: r.results,failures: []})));
	return systemPositions(profile,r);
}

/**
 * Compare complete named restores to the earlier product without granting any implicit install credit.
 *
 * @param raw - Independently verified earlier NuGet receipt.
 * @param repaired - New product's replay of both original build passes.
 */
export function compareNugetDeliveries(raw,repaired)
{
	assert.equal(sha256(raw),"c9902283928b970b059932f829fdf2d423e07b4e69e77fe193e5b1eca8b879d5");
	return compareSystems("dotnet",JSON.parse(raw),repaired,repairedNugetLane);
}

/**
 * Compare the repaired crate builds to the independently verified earlier Cargo corpus.
 *
 * @param raw - Earlier release corpus receipt bytes.
 * @param repaired - Replayed repaired Cargo corpus, including named clients.
 */
export function compareCargoDeliveries(raw,repaired)
{
	assert.equal(sha256(raw),"41a824ab63f9a6b2f1665efabb54b7d438d29a458577b21332a9449c48ecdd6e");
	return compareSystems("rust",JSON.parse(raw),repaired,repairedCargoLane);
}
const compareSystems=(profile,old,repaired,select)=>{
	assert.deepEqual(systemCorpusClaims(profile,old),old.positions);
	assert.deepEqual(systemCorpusClaims(profile,repaired,select(repaired.hosted.run,repaired.hosted.job)),repaired.positions);
	const rows=[];
	for(const f of Object.keys(profile==="rust"?rustFixtures:nugetFixtures))for(const [i,row] of repaired.results[f].entries())
	{
		const earlier=old.results[f][i];assert.equal(earlier.path,row.path);
		const comparison=r=>({...r.results[f][i],input: r.inputs[f],positions: r.scopes[f]});
		const a=comparison(old),b=comparison(repaired);assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort());
		rows.push({fixture: f,route: row.path,earlierArchive: earlier.archive.sha256,repairedArchive: row.archive.sha256,changed: Object.keys(a).filter(k=>canonicalJson(a[k])!==canonicalJson(b[k])).sort()});
	}
	return {earlierProduct: old.product,earlierUpload: old.hosted.id,repairedUpload: repaired.hosted.id,rows};
};
