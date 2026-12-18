/** @file Reconcile an earlier installed result by its exact delivery and consumers, not by position labels. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusPackages} from "./candidate-npm-corpus.mjs";
import {npmCorpusClaims,repairedNpmLane,successorNpmLane} from "./successor-npm-corpus.mjs";

/**
 * The raw npm producer installs two tarballs in the browser application. This comparison
 * identifies equal deliveries, but deliberately grants no component-only browser credit.
 *
 * @param earlierRaw - Original pinned six-release receipt from the earlier product.
 * @param receipt - Independently checked six-release receipt from the repaired product.
 */
export function compareNpmCorpusDeliveries(earlierRaw,receipt)
{
	assert.equal(sha256(earlierRaw),"8282b47c2eff1d3bf537c7742fee95eaf0eef74ce347ad6004428a23646cd2cc");
	const earlier=JSON.parse(earlierRaw);assert.equal(earlier.scope,"successor-npm-installed-corpus");assert.equal(receipt.scope,"repaired-npm-original-corpus-before-named-clients");
	for(const [r,lane] of [[earlier,successorNpmLane],[receipt,repairedNpmLane]])
	{
		assert.deepEqual([r.product,r.verifier,r.hosted.runId,r.hosted.job.id],[lane.artifactProduct,lane.verifier,lane.run,lane.job]);
		assert.deepEqual(r.hosted,r.documents["npm-direct-corpus"].hosted);assert.deepEqual(r.positions,npmCorpusClaims(r,lane));
	}
	const rows=[];
	for(const fixture of Object.keys(corpusPackages))for(const [i,route] of ["ordinary-source","reviewed-ir"].entries())
	{
		const records=[earlier,receipt].map(({documents: d})=>{
			const orig=d["npm-direct-corpus"].results[fixture][i],publicRun=d["npm-report-"+fixture].runs[i];
			const typed=(fixture==="records"?d["npm-strict-records"].routes:d["npm-strict-callbacks"].results[fixture])[i];
			assert.deepEqual([orig.path,publicRun.path,typed.path],[route,route,route]);
			const signature=fixture==="records"?null:d["npm-export-positions"].results[fixture][i];
			return {
				component: orig.component
				, runtime: orig.runtime
				, receipt: orig.receipt
				, dependencyGraph: typed.resolved
				, author: orig.sourceSha256
				, caller: orig.consumerSha256
				, declarations: typed.declarationsSha256
				, typedCaller: typed.sourceSha256
				, typedHelper: typed.helper??null
				, emittedCaller: typed.emittedSha256
				, emittedHelper: typed.emittedHelper??null
				, exportChecks: signature
				, compiler: {tsc: typed.tsc,sha256: typed.compilerSha256}
				, node: typed.node
				, browsers: publicRun.browsers.map(b=>[b.engine,b.version])
				, observed: {js: orig.result,typed: typed.result,browsers: publicRun.browsers.map(b=>b.result)}
			};
		});
		const [old,now]=records,mismatches=Object.keys(old).filter(k=>canonicalJson(old[k])!==canonicalJson(now[k]));
		rows.push({
			fixture
			, route
			, earlierComponent: old.component
			, repairedComponent: now.component
			, earlierRuntime: old.runtime
			, repairedRuntime: now.runtime
			, identicalDelivery: !["component","runtime","receipt","dependencyGraph","declarations"].some(k=>mismatches.includes(k))
			, mismatches
		});
	}
	return {earlier: earlier.product,product: receipt.product,earlierUpload: earlier.hosted.artifact.id,repairedUpload: receipt.hosted.artifact.id,rows};
}
