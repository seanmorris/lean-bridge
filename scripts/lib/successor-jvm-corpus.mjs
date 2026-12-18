/** @file Keep JVM package identity, caller direction and both authoring routes distinct. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {jvmFixtures} from "./candidate-jvm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkRepairedMavenResolution} from "./repaired-jvm-resolution.mjs";

export const jvmCorpusLane={
	verifier: "b5d465fb42bf510ab8b96ab7fe9e8c4ebf53081f"
	, artifactProduct: "c601940973e36c37c08b118f29538180f435b2ae"
	, run: 48924466578,job: 150471450987,only: "jvm-corpus"
	, workflow: "candidate-jvm-corpus.yml",tag: "unified-jvm-corpus"
	, title: "Installed successor Java and Kotlin corpus"
	, setup: ["Check out the immutable PR candidate separately","Install the pinned producer toolchain"]
	, execution: "Build twice and run the original Java and Kotlin callers"
	, uploadStep: "Retain Maven handoffs and installed caller evidence"
	, requireSuccess: true,maxMiB: 768
};
export const repairedJvmCorpusLane={
	...jvmCorpusLane
	, artifactProduct: workshopPackageProduct
	, verifier: "89e613a0b2f9d55323281c8d43744f662f599244"
	, run: 48962778811
	, job: 150595584305
	, tag: "repaired-jvm-corpus"
	, title: "Install repaired Java and Kotlin corpus by Maven coordinate"
	, setup: [...jvmCorpusLane.setup,"Verify the closed third-party Maven feed"]
};
/**
 * Attribute only public argument, return, field and callback directions observed by the actual client.
 *
 * @param r - Replayed build comparisons and original public callers.
 * @param lane - Pinned hosted producer (or named frozen diagnostic control).
 */
export function jvmCorpusClaims(r,lane=jvmCorpusLane)
{
	const ids=new Set(),fixtures=lane.only==="jvm-structured"?["structured-callables"]:Object.keys(jvmFixtures);
	assert.deepEqual([r.product,r.verifier,r.hosted.run,r.hosted.job,r.hosted.attempt],[lane.artifactProduct,lane.verifier,lane.run,lane.job,1]);
	const repaired=r.product===workshopPackageProduct;
	assert.equal(r.scope,repaired?"repaired-jvm-installed-corpus":r.product===jvmCorpusLane.artifactProduct?"successor-jvm-installed-corpus":"frozen-jvm-control-no-successor-credit");
	if(repaired)
	{
		assert.deepEqual(lane,repairedJvmCorpusLane);
		for(const block of [r.installs,r.sharedArchives])assert.deepEqual(Object.keys(block).sort(),[...fixtures].sort());
	}
	assert.match(r.hosted.digest,/^sha256:[0-9a-f]{64}$/u);
	assert.deepEqual(Object.keys(r.results).sort(),[...fixtures].sort());assert.deepEqual(Object.keys(r.passes).sort(),[...fixtures].sort());
	assert.equal(r.comparison,sha256(canonicalJson({candidate: r.product,verifier: r.verifier,results: r.results,failures: []})));
	for(const f of fixtures)
	{
		const builds=r.passes[f],routes=r.results[f];assert.deepEqual(Object.keys(builds).sort(),["first","second"]);
		assert.deepEqual(builds.first.facts,builds.second.facts);assert.deepEqual(builds.first.packages,builds.second.packages);
		assert.deepEqual(routes.map(v=>v.path),["ordinary-source","reviewed-ir"]);assert.notEqual(routes[0].source,routes[1].source);
		if(repaired)
		{
			const refs=Object.fromEntries(routes.flatMap(row=>row.artifacts.map(a=>[row.path+"/handoff/"+a.path,{bytes: a.bytes,sha256: a.sha256}])));
			assert.equal(r.sharedArchives[f],sha256(canonicalJson(refs)));
			assert.deepEqual(Object.keys(r.installs[f]).sort(),routes.map(row=>row.path));
		}
		for(const pass of Object.values(builds))for(const k of ["tap","report","test"])assert.match(pass[k],/^[0-9a-f]{64}$/u);
		for(const row of routes)
		{
			const p=builds.first.packages[row.path];
			if(repaired)checkRepairedMavenResolution(f,r.installs[f][row.path],p.jar,p.pom);
			assert.deepEqual([row.artifacts.find(a=>a.path.endsWith(".jar"))?.sha256,row.artifacts.find(a=>a.path.endsWith(".pom"))?.sha256,row.receipt,row.model,row.bindingIr,row.runtime],[p.jar,p.pom,p.receipt,p.model,p.binding,p.runtime]);
			assert.deepEqual(row.callers.map(v=>v.profile),["java","kotlin"]);
			for(const c of row.callers)
			{
				assert.ok(c.checks>jvmFixtures[f][2]);assert.equal(c.rejections.length,jvmFixtures[f][3][c.profile==="java"?0:1]);
				const facts=builds.first.facts[row.path][c.profile];assert.equal(facts.length,{callables: 19,compounds: 3,"structured-callables": 8}[f]);
				for(const {shape,positions} of facts)for(const site of positions)
				{
					assert.ok(!(shape==="unit"&&site==="callback-parameter"),"Unobserved Unit callback argument");
					ids.add([c.profile,shape,row.path,site].join("/"));
				}
			}
		}
	}
	return [...ids].sort();
}

/**
 * Compare each actual Maven handoff and public caller with its predecessor. A difference is
 * reported, not treated as a reason to transfer or discard evidence from a different build.
 *
 * @param previous - Bytes of the previously verified JVM receipt.
 * @param repaired - Independently verified current receipt.
 */
export function compareJvmCorpusDeliveries(previous,repaired)
{
	assert.equal(sha256(previous),"5e24a4b577e366b43c10d340f6e1ac4d85b653fd56222a2b69e8121b37a655df");
	const earlier=JSON.parse(previous);assert.deepEqual(earlier.positions,jvmCorpusClaims(earlier));assert.deepEqual(repaired.positions,jvmCorpusClaims(repaired,repairedJvmCorpusLane));
	const rows=[];
	for(const f of Object.keys(jvmFixtures))for(const [i,route] of ["ordinary-source","reviewed-ir"].entries())
	{
		const values=[earlier,repaired].map(r=>{
			const row=r.results[f][i],pass=r.passes[f].first;assert.equal(row.path,route);
			return {...pass.packages[route],source: row.source,publicCallers: row.callers,observations: pass.facts[route],test: pass.test,tools: r.versions};
		});
		const [old,now]=values,changed=Object.keys(old).filter(k=>canonicalJson(old[k])!==canonicalJson(now[k]));
		rows.push({fixture: f,route,earlierJar: old.jar,repairedJar: now.jar,earlierPom: old.pom,repairedPom: now.pom,identicalPackageBytes: old.jar===now.jar&&old.pom===now.pom,changed});
	}
	return {earlierProduct: earlier.product,earlierUpload: earlier.hosted.upload,repairedUpload: repaired.hosted.upload,rows};
}

/**
 * Admit the independently reinstalled Maven releases, not an equally sized previous matrix.
 *
 * @param previous - Authenticated earlier receipt used for the delivery comparison.
 * @param raw - Actual bytes of the repaired, independently reproduced receipt.
 */
export function verifiedRepairedJvmCases(previous,raw)
{
	assert.equal(sha256(raw),"3db30d390d0fdbb61ac722552abddccfb58430fac0ea77fa5c90bdc27d75b25a");
	const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));
	assert.deepEqual(r.hosted,{
		run: repairedJvmCorpusLane.run
		, job: repairedJvmCorpusLane.job
		, attempt: 1
		, upload: 16613555098
		, bytes: 322962531
		, digest: "sha256:fc8f87f4a10e2daf5b7910601bb29d6c74d8a92d20a53cb8560db4666f274fc0"
		, log: "7639651cfa1235d4fa6f345a1e7fa5d95f9922d3c2f8217a0f0e8fc827b68a2c"
	});
	assert.deepEqual(r.earlierDeliveries,compareJvmCorpusDeliveries(previous,r));
	return r.positions;
}
