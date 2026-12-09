/** @file Bind a browser receipt to the independent archive replay, not to an unrelated successful caller. */
import assert from "node:assert/strict";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {gapProjects} from "./candidate-npm-gap-archives.mjs";
import {gapOrigins} from "./candidate-npm-gap-origin.mjs";
import {checkGapRow} from "./candidate-npm-gap-clients.mjs";

export const gapClientVerifier="aad2cdf974aab2919d05ee1ff627064ee6d52c23";
/**
 * Check both author identities, the real dependency archives, every client and both independent installations.
 *
 * @param module - Public package under qualification.
 * @param report - Hosted consumer artifact.
 * @param local - Independent repeat from the same uploaded releases.
 */
export function checkGapReceipt(module,report,local)
{
	const p=gapOrigins[module],o=report.original;
	assert.deepEqual([report.schemaVersion,report.scope,report.candidate,report.verifier,report.module],[1,"installed-npm-gap",corpusCandidate,gapClientVerifier,module]);
	assert.deepEqual([local.schemaVersion,local.scope,local.candidate,local.module],[1,"node-only-npm-gap",corpusCandidate,module]);
	assert.deepEqual(local.original,o);assert.deepEqual([o.run,o.job,o.verifier,o.attempt],[p.run,p.job,p.verifier,1]);
	assert.ok(Number.isSafeInteger(o.upload) && o.upload>0 && Number.isSafeInteger(o.bytes) && o.bytes>0 && o.bytes<=64*1024**2);assert.match(o.digest,/^sha256:[a-f0-9]{64}$/u);
	for(const h of [o.log,o.report]) assert.match(h,/^[a-f0-9]{64}$/u);
	const routes=["ordinary","reviewed"],selected=o.builds.filter(b=>b.module===module),peer=o.builds.find(b=>b.module==="Inspector");
	assert.deepEqual(o.builds.map(b=>[b.module,b.route]),[...module==="Gauge"?[["Inspector","ordinary"]]:[],...routes.map(r=>[module,r])]);
	assert.deepEqual(report.rows.map(r=>r.route),routes);assert.deepEqual(local.rows.map(r=>r.route),routes);
	const [a,b]=selected;assert.notEqual(a.receipt,b.receipt);assert.notEqual(a.component.sha256,b.component.sha256);
	for(const f of o.builds)
	{
		assert.equal(f.tree,gapProjects[f.module][f.route]);assert.deepEqual([f.runtime,f.runtimeIdentity,f.main],[a.runtime,a.runtimeIdentity,a.main]);
		for(const h of [f.compiler,f.extractor,f.binding,f.declarations,f.ir,f.tree,f.receipt,f.component.sha256,f.side,f.main,f.runtime.sha256]) assert.match(h,/^[a-f0-9]{64}$/u);
		if(f.route==="ordinary") assert.equal(f.review,null);else assert.equal(f.review,f.ir);
	}
	if(peer)
	{assert.deepEqual([a.broker,b.broker],[peer.broker,peer.broker]);assert.notEqual(a.side,peer.side);}
	for(const [i,r] of report.rows.entries())
	{
		const loc=local.rows[i];checkGapRow(module,r,selected[i],peer,false);checkGapRow(module,loc,selected[i],peer,true);
		const {engines,wasm,...offline}=r;assert.ok(engines && wasm);assert.deepEqual(offline,loc);
	}
}
