/** @file Check stock package resolution, caller observations, and both relocation runs against authenticated producers. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {portableSignatureHistory} from "./repaired-portable-signature-builds.mjs";
import {portableDependentKeys} from "./candidate-portable-dependent-cells.mjs";
import {portableDefaultKeys} from "./candidate-portable-defaults-cells.mjs";
import {stockPortableCaller} from "./stock-portable-caller.mjs";
import {checkPortableResolver} from "./successor-portable-checked-resolution.mjs";
import {comparePortableInstalls} from "./successor-portable-checked-replay.mjs";
const hash=v=>sha256(canonicalJson(v)),routes=["ordinary-source","reviewed-ir"],hosts=["python","ruby","rust"];
const image="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
/**
 * Match the portable signature applications to the corresponding producer builds.
 *
 * @param suite - Selected application or signature suite.
 * @param producer - Verified producer receipt.
 * @param rows - Recorded observations by author route.
 */
export async function checkStockPortableSignatures(suite,producer,rows)
{
	const history=await portableSignatureHistory(suite),product=producer.candidate,repair=product===workshopPackageProduct;
	const ids=(suite==="defaults"?portableDefaultKeys:portableDependentKeys)(history);assert.equal(new Set(ids).size,6);
	if(!repair)
	{assert.equal(product,corpusCandidate);assert.deepEqual(producer,history);}
	else
	{
		assert.deepEqual([producer.verifier,producer.scope,producer.hosted.attempt],["c9cf8e4de556d62292cf09d52193fafbcff717a7","repaired-"+history.scope,1]);
		for(const k of ["run","job"])assert.ok(Number.isSafeInteger(producer.hosted[k])&&producer.hosted[k]>0&&producer.hosted[k]!==history.hosted[k]);
	}
	assert.deepEqual(rows.map(r=>r.route),routes);const tools=new Map();
	for(const {route,origin,receipt,applications} of rows)
	{
		const record=producer.records[route].first,prior=history.records[route].first,release=prior.trial.release,hosted=producer.hosted;
		assert.deepEqual([record.trial.release,record.packages],[release,prior.packages]);assert.equal(hash(receipt),release.receipt);
		assert.deepEqual(origin,{
			product
			, suite
			, route
			, release
			, producer: hash(producer)
			, run: hosted.run
			, job: hosted.job
			, attempt: 1
			, log: producer.log
			, control: hosted.uploads.control
			, upload: hosted.uploads["first-"+(route==="ordinary-source"?"ordinary":"reviewed")]});
		assert.deepEqual(applications.map(a=>a.profile),hosts);assert.deepEqual(receipt.packages.map(p=>p.target).sort(),["cargo","pypi","rubygems"]);
		for(const app of applications)
		{
			const h=app.profile,c=stockPortableCaller(suite,h),pkg=receipt.packages.find(p=>p.target===c.target),f=record.packages[h];
			assert.deepEqual([app.product,app.route,app.suite,app.image,app.receipt],[product,route,suite,image,release.receipt]);
			assert.deepEqual([pkg.name,pkg.version,pkg.ecosystem,pkg.role,pkg.artifacts],[c.name,"1.0.0",c.target,"component",[release.archives[c.target]]]);
			assert.deepEqual(app.identities.map(t=>t.file),h==="python"?["bin/python3.11","bin/python3.12"]:h==="ruby"?["bin/ruby","bin/gem"]:["bin/rustc","bin/cargo"]);
			for(const t of app.identities)assert.match(t.sha256,/^[a-f0-9]{64}$/u);
			const versions=app.identities.map(t=>t.version);
			if(h==="python")assert.deepEqual(versions,["Python 3.11.18","Python 3.12.16"]);
			else if(h==="ruby")
			{assert.match(versions[0],/^ruby 3\.3\.12 /u);assert.match(versions[1],/^\d+(\.\d+)+$/u);}
			else
			{assert.match(versions[0],/^rustc 1\.90\.0 /u);assert.match(versions[1],/^cargo 1\.90\.0 /u);}
			if(tools.has(h))assert.deepEqual(app.identities,tools.get(h));else tools.set(h,app.identities);
			assert.equal(app.trials.length,h==="python"?2:1);
			for(const [i,t] of app.trials.entries())
			{
				const before=prior.trial.clients[h][i];checkPortableResolver(c.name,{profile: h,trace: t,pkg,client: before.source,bounds: before.bounds,vendor: release.vendor,requires: f.requires,version: before.version});
				for(const key of ["source","bounds","archive","observations"])assert.deepEqual(t[key],before[key]);
				assert.deepEqual(t.observations,[false,true].map(relocated=>({relocated,outputs: [c.success+":"+c.checks+"\n",c.boundary]})));
				if(h!=="ruby")assert.equal(t.inner,f.inner);if(h!=="rust")assert.equal(t.interpreter,app.identities[i].sha256);
				if(suite==="defaults"&&h==="rust")
				{assert.deepEqual(t.probes,before.probes);assert.deepEqual([t.probes.lines,t.probes.exit],[[2,3],101]);}
				if(repair)for(const pass of ["first","second"])comparePortableInstalls(h,producer.records[route][pass].trial.clients[h][i],t);
			}
		}
	}
	return ids;
}
