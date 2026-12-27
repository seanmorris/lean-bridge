/** @file Reconstruct the signed-off job's comparison from package bytes, two builds and each downstream caller. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {beforeInstalledReleaseSource} from "../../tests/helpers/installed-release-source-history.mjs";
import {finReplayLane} from "./candidate-fin-replay-lanes.mjs";
import {finLanguages} from "./candidate-language-fin.mjs";
import {checkStockFinApplications} from "./stock-portable-fin-handoff.mjs";
import {portableFinBaseline,portableFinVerifier} from "./stock-portable-fin-origin.mjs";
import {stockPortableFinReview} from "./stock-portable-fin-reviews.mjs";
import {comparePortableInstalls} from "./successor-portable-checked-replay.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),hosts=Object.keys(finLanguages);
const image="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
const keys=(v,expected)=>assert.deepEqual(Object.keys(v).sort(),[...expected].sort());
/**
 * Read the pinned Fin upload identities.
 */
export async function pinnedStockFinUploads()
{
	const raw=await readFile(new URL("../../docs/evidence/package-repair-f3376a0/portable-bounded-callback-uploads.json",import.meta.url));
	assert.equal(sha256(raw),"84aee318e150e1bb1d0def88aea22dd8e389419b0b146496a5f00dbbdc3a1d9c");return JSON.parse(raw);
}
/**
 * Check one Fin author route against the authenticated producer.
 *
 * @param suite - Selected application or signature suite.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param r - Installation evidence for the selected release.
 * @param authenticated - Verified producer and upload identities.
 * @param roots - Previously seen build roots used to check isolation.
 */
export async function checkStockFinRoute(suite,route,r,authenticated=null,roots=new Set())
{
	const old=portableFinBaseline(suite),lane=finReplayLane(suite),b=old.routes.find(v=>v.route===route);assert.ok(b);
	const repair=authenticated!==null,product=repair?workshopPackageProduct:old.candidate,verifier=repair?portableFinVerifier:old.verifier;
	if(repair)
	{const pin=(await pinnedStockFinUploads())[suite];assert.deepEqual(authenticated,{origin: pin.origin,comparison: pin.comparisons[route]});}
	const origin=repair?authenticated.origin:{run: old.hosted.run,job: old.hosted.job,attempt: 1,verifier,log: old.log,upload: old.hosted.uploads[route]};
	assert.deepEqual([r.scope,r.suite,r.route,r.product,r.origin,r.release.receipt],["stock-portable-bounded-callbacks",suite,route,product,origin,b.receipt]);
	assert.deepEqual([r.vendor.sha256,r.vendor.lockSha256,r.vendor.packages.length],[b.vendor.archive,b.vendor.lock,b.vendor.packages]);
	const review=await stockPortableFinReview(suite);assert.deepEqual(lane.contract(review),b.contract);
	const targets={},sources={},paths=["LICENSE",lane.leanFile,"lakefile.toml","lean-toolchain","package.json"].map(p=>lane.fixture+"/"+p);
	keys(r.hosts,hosts);keys(r.producerRuns,hosts);keys(r.packages,hosts);
	for(const [p,{target,ext}] of Object.entries(finLanguages))
	{
		paths.push(lane.source(p,ext),lane.bounds(ext));targets[target]={name: lane.packageName,version: "1.0.0"};
		const pkg=r.packages[p],app=r.hosts[p];
		assert.deepEqual([pkg.name,pkg.version,pkg.target,pkg.role,pkg.runtimeDelivery,pkg.requires,pkg.artifacts,pkg.runtimeIdentity],
			[lane.packageName,"1.0.0",target,"component","embedded",[],[r.release.archives[target]],b.runtime]);
		assert.equal(pkg.artifacts[0].sha256,b.packages[p].archive);
		assert.deepEqual([app.image,app.product,app.route,app.suite,app.profile,app.receipt],[image,product,route,suite,p,b.receipt]);
		if(!repair)assert.deepEqual(r.producerRuns[p],b.runs[p]);
		else await checkStockFinApplications(suite,p,b,pkg,r.vendor,p==="python"?r.producerRuns[p]:[r.producerRuns[p]]);
		await checkStockFinApplications(suite,p,b,pkg,r.vendor,app.trials,repair?r.producerRuns[p]:undefined);
	}
	// Both historical installers used Lean 4.32.2. Rewind only the recorded
	// toolchain transition; the aggregate source-set digest still checks every byte.
	const toolchain=lane.fixture+"/lean-toolchain";
	for(const p of paths)
	{
		const bytes=await readFile(new URL("../../"+p,import.meta.url));
		sources[p]=sha256(p===toolchain?beforeInstalledReleaseSource(p,bytes,sha256("leanprover/lean4:v4.32.2\n")):bytes);
	}
	assert.equal(hash(sources),lane.sourceSet);
	const names=Object.keys(targets).sort();keys(r.release.archives,names);
	const archives=names.map(k=>r.release.archives[k]),identity={sourceTree: b.sourceTree,receipt: b.receipt,model: b.model,binding: b.binding,archives};
	const captures=r.captures;assert.equal(captures.length,repair?2:0);
	for(const [i,c] of captures.entries())
	{
		assert.deepEqual(c,{
			product
			, route
			, pass: ["first","second"][i]
			, tree: b.sourceTree
			, author: c.author
			, output: c.output
			, cache: {policy: "off",directory: null}
			, targets: names
			, config: hash({...lane.configure(route),targets})
			, binding: b.binding
			, model: b.model
			, review: route==="reviewed"?lane.reviewSha:null
			, runtime: b.runtime
			, receipt: b.receipt
			, archives: Object.fromEntries(names.map(n=>[n,[r.release.archives[n]]]))});
		for(const k of [c.author,c.output])
		{assert.match(k,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(k),"reused cold-build root");roots.add(k);}
	}
	const comparison={
		schemaVersion: 1
		, candidate: product
		, verifier
		, route
		, sources
		, contract: b.contract
		, tools: b.tools
		, builds: [identity,identity]
		, runs: r.producerRuns
		,
		...repair||suite==="option-fin"?{suite}:{},...repair?{reviewSha256: lane.reviewSha,captures}:{}};
	assert.deepEqual([hash(comparison),r.comparison],[r.comparison,repair?authenticated.comparison:b.comparison],"original comparison must commit to every trace and build");
}
/**
 * Compare original and repaired Fin routes and collect distinct positions.
 *
 * @param suite - Selected application or signature suite.
 * @param controls - Original Fin route observations.
 * @param repairs - Corresponding repaired Fin route observations.
 * @param authenticated - Verified producer and upload identities.
 * @param occupied - Matrix positions already credited by another receipt.
 * @param roots - Previously seen build roots used to check isolation.
 */
export async function qualifyStockFinPair(suite,controls,repairs,authenticated,occupied,roots=new Set())
{
	const routes=["ordinary","reviewed"],position=suite==="language-fin"?"callback-parameter":"callback-result",ids=[];
	assert.deepEqual(controls.map(r=>r.route),routes);assert.deepEqual(repairs.map(r=>r.route),routes);
	assert.equal(authenticated.origin.verifier,portableFinVerifier);
	assert.deepEqual([authenticated.origin.run,authenticated.origin.job,authenticated.origin.attempt],[49095244506,151020640734,1]);
	keys(authenticated.comparisons,routes);assert.notEqual(authenticated.comparisons.ordinary,authenticated.comparisons.reviewed);
	for(const [i,route] of routes.entries())
	{
		const a=controls[i],b=repairs[i];await checkStockFinRoute(suite,route,a);
		await checkStockFinRoute(suite,route,b,{origin: authenticated.origin,comparison: authenticated.comparisons[route]},roots);
		for(const k of ["release","vendor","packages"])assert.deepEqual(a[k],b[k]);
		for(const p of hosts)
		{
			const one=a.hosts[p],two=b.hosts[p];assert.deepEqual(one.identities,two.identities);
			for(const [j,t] of one.trials.entries())comparePortableInstalls(p,t,two.trials[j]);
			const id=[p,"fin",i?"reviewed-ir":"ordinary-source",position].join("/");assert.ok(!occupied.has(id),id);ids.push(id);
		}
	}
	assert.equal(new Set(ids).size,6);return ids;
}
