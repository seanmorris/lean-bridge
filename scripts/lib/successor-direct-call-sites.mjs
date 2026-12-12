/** @file Relate the two direct callable ownership sites to distinct installed consumers of the fixed product. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {directIdentityPositions,identityRoutes} from "./candidate-callable-identity.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const directCallParents={
	"npm-corpus": ["8282b47c2eff1d3bf537c7742fee95eaf0eef74ce347ad6004428a23646cd2cc","node-javascript","node-typescript","browser-javascript","browser-react","browser-worker"]
	, "jvm-corpus": ["5e24a4b577e366b43c10d340f6e1ac4d85b653fd56222a2b69e8121b37a655df","java","kotlin"]
	, "cargo-corpus": ["41a824ab63f9a6b2f1665efabb54b7d438d29a458577b21332a9449c48ecdd6e","rust"]
	, "nuget-corpus": ["c9902283928b970b059932f829fdf2d423e07b4e69e77fe193e5b1eca8b879d5","dotnet"]
	, "pypi-corpus": ["c1a3e8c8867849dab3af85a7de238478a13d600a5dada617afa2518646b54e6d","python"]
	, "rubygems-corpus": ["f3a5d39da8356ed4c572c2a2c419f5bc5af79b7437a6e5a90d8687de1c20bf49","ruby"]
	, "perl-callables": ["f5ddc0565d7e56a8e5b195db4076deefa10b86cc40c8e5bdc30b47587dee74dd","perl"]
};
export const repairedDirectParents={
	"npm-corpus": "198317ec5df2218aefc90cca0adad4ff407be4a93b54c4f07eb538c2d8b22438"
	, "jvm-corpus": "3db30d390d0fdbb61ac722552abddccfb58430fac0ea77fa5c90bdc27d75b25a"
	, "cargo-corpus": "efbe6ad6f19db98026d54e9a5d0f0e8299712540bc0bc3b2b4a8d0400f0e145b"
	, "nuget-corpus": "5b3c0ea6cd79a990a2ef99ec89c23b2dbcef5be129ca1dcec38c6fe011e32588"
	, "pypi-corpus": "f6e14670eba46a03c77099130110b105ebba7b9cafaa740c15ccd033f4f4871e"
	, "rubygems-corpus": "342b0a86d10b79406e9c5dd7eb3338b19e3a04f1e862dc01538239e65f9223b8"
};
/**
 * Select the existing package receipt (npm stores its seven original documents together).
 *
 * @param key - Repaired package corpus.
 */
export const repairedDirectFile=key=>key==="npm-corpus"?"npm-original-corpus.json":key+"-hosted.json";

/**
 * A managed report, a JavaScript engine observation and an emitted TS client provide different evidence.
 * Only a borrowed callback parameter and a leased closure result are claimed.
 *
 * @param key - Pinned primary receipt (not the archive ecosystem inferred from a filename).
 * @param parent - Already qualified exact installed calls on this release.
 * @param r - Additional byte-verified ownership witnesses for that same archive.
 * @param repair - Require the independently qualified repaired release archive.
 */
export function directCallSites(key,parent,r,repair=false)
{
	const [original,...hosts]=directCallParents[key],npm=key==="npm-corpus",perl=key==="perl-callables",base=npm?parent.documents["npm-direct-corpus"]:parent;
	if(repair)assert.ok(Object.hasOwn(repairedDirectParents,key));
	const pin=repair?repairedDirectParents[key]:original,product=repair?workshopPackageProduct:successorNpmProduct;
	assert.deepEqual([sha256(canonicalJson(parent)),r.parent,parent.product??parent.candidate,r.product],[pin,pin,product,product]);
	assert.equal(r.lean,"1517248d4bc1c592c3b1e9907203792f904a1057f8182d1af9b376a317b937c0");
	const h=base.hosted;assert.deepEqual([r.upload,r.digest],[h.artifact?.id??h.upload??h.id,h.artifact?.apiDigest??h.digest]);
	const rows=perl?base.rows:base.results.callables;
	assert.deepEqual(rows.map(row=>row.path),identityRoutes);assert.deepEqual(r.routes.map(row=>row.path),identityRoutes);
	const ids=[];
	for(const [i,row] of rows.entries())
	{
		const w=r.routes[i],report=npm?parent.documents["npm-report-callables"].runs[i]:null;
		assert.deepEqual([w.binding,w.receipt,w.contract],[npm?report.receipt.bindingIrSha256:row.bindingIr??row.binding,row.receipt,directIdentityPositions]);
		assert.deepEqual(Object.keys(w.callers).sort(),[...hosts].sort());
		if(npm)
		{
			assert.deepEqual([w.component,w.runtime],[row.component,row.runtime]);
			assert.deepEqual(report.browsers.map(b=>b.engine),["chromium","firefox","webkit"]);
			for(const b of report.browsers)assert.deepEqual(b.result,{page: row.result,react: row.result,worker: row.result});
		}
		for(const host of hosts)
		{
			const witness=w.callers[host];
			if(host==="node-typescript")
			{
				const t=witness;assert.deepEqual([t.receiptSha256,t.component,t.runtime,t.relocated],[row.receipt,row.component,row.runtime,true]);
				assert.deepEqual(t.resolved.direct,{callables: "1.0.0"});
				assert.deepEqual(t.resolved,parent.documents["npm-strict-callbacks"].results.callables[i].resolved);
				assert.equal(t.sourceSha256,"be42d1c23882f85b9e364580c989c6f73da95ded9845b3df53dc44dadd09fd57");
				assert.equal(t.declarationsSha256,parent.documents["npm-export-positions"].results.callables[i].declarations);
				assert.deepEqual(t.result,{calls: 2,values: [4294967295,7,9],expired: true,disposed: true,recovered: 42});
			}
			else if(perl)
			{
				assert.equal(witness.source,parent.caller);assert.equal(row.installs.length,8);
				assert.deepEqual(witness.stdout,row.installs.map(x=>x.stdout));
			}
			else
			{
				const observed=npm?{source: row.consumerSha256,checks: report.result.checks}:(row.callers?.find(c=>c.profile===host)??row.facts);
				assert.deepEqual(witness,{source: observed.source??observed.caller,checks: observed.checks});assert.ok(witness.checks>1000);
			}
			for(const [shape,{position}] of Object.entries(directIdentityPositions))ids.push([host,shape,row.path,position].join("/"));
		}
	}
	return ids.sort();
}
/**
 * Compare each observed lifetime with the same public calls from the previous qualification.
 *
 * @param prior - Intact earlier coverage receipt, not a list of supported shape names.
 * @param key - Original language package corpus.
 * @param parent - Accepted repaired archive and installed consumer receipt.
 * @param r - New direct-call inspection and (for TypeScript) the newly compiled and relocated client.
 */
export function compareDirectRepair(prior,key,parent,r)
{
	assert.equal(sha256(prior),"7aa077c3956268007445f72d724a81aff27ce1f8a70e95ac39bc907554b061b0");
	const old=JSON.parse(prior).cases[key],positions=directCallSites(key,parent,r,true);
	assert.notEqual(r.upload,old.upload);assert.deepEqual(positions,old.positions);assert.equal(r.lean,old.lean);
	return r.routes.map((w,i)=>{
		const before=old.routes[i];assert.deepEqual([w.path,w.contract],[before.path,before.contract]);
		for(const [host,newCaller] of Object.entries(w.callers))
		{
			const previous=before.callers[host];
			if(host==="node-typescript")
			{
				assert.deepEqual([newCaller.sourceSha256,newCaller.result,newCaller.relocated],[previous.sourceSha256,previous.result,true]);
				for(const digest of [newCaller.emittedSha256,newCaller.compilerSha256])assert.match(digest,/^[0-9a-f]{64}$/u);
				assert.ok(newCaller.tsc&&newCaller.node);
			}
			else assert.deepEqual(newCaller,previous);
		}
		return {path: w.path,earlier: before.receipt,repaired: w.receipt,bindingChanged: w.binding!==before.binding};
	});
}
