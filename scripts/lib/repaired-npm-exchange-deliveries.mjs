/** @file Keep actual exchanges distinct from earlier installs, even when their package bytes match. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkExchangeInputs} from "./repaired-npm-exchange-inputs.mjs";
import {checkExchangeInstallReceipt,exchangeParents} from "./repaired-npm-exchange-controls.mjs";
import {repairedExchangeProducer} from "./successor-npm-exchange-origin.mjs";
import {exchangeObservedPositions,namedExchangePositions} from "./successor-npm-exchange-positions.mjs";
/**
 * Validate each route's original and reinstalled consumer behavior; report delivery changes separately.
 *
 * @param parent - Exact authenticated previous-release receipt.
 * @param r - Repaired upload, named installs, local versions and public results.
 */
export function compareRepairedExchanges(parent,r)
{
	const {suite,hosted: h}=r;assert.equal(sha256(parent),exchangeParents[suite]);const old=JSON.parse(parent);
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier],[1,"repaired-installed-by-name-npm-"+suite,workshopPackageProduct,repairedExchangeProducer]);
	assert.deepEqual([h.attempt,h.conclusion,h.suiteConclusion],[1,"success","success"]);
	for(const k of ["run","job","upload","bytes"])assert.ok(Number.isSafeInteger(h[k])&&h[k]>0);
	for(const k of ["run","job","upload"])assert.notEqual(h[k],old.hosted[k]);
	assert.ok(h.bytes<=80*1024**2);assert.match(h.digest,/^sha256:[a-f0-9]{64}$/u);
	assert.deepEqual([r.named.scope,r.named.product,r.named.verifier,r.named.suite,r.named.comparison],["repaired-by-name-npm-exchange",r.candidate,r.verifier,suite,r.comparison]);
	const expected=namedExchangePositions(suite,old),actual=exchangeObservedPositions(suite,r);assert.deepEqual(actual,expected);
	checkExchangeInputs(suite,{trees: r.rows.map(v=>v.sourceTree),sources: r.sources,inputs: r.inputs??null});
	assert.deepEqual(Object.keys(r.local).sort(),["ordinary","reviewed"]);
	return r.rows.map((row,i)=>{
		const before=old.rows[i],route=row.route,clients=r.named.rows[route];
		for(const k of ["route","sourceTree","binding","contract"])assert.deepEqual(row[k],before[k]);
		assert.deepEqual(Object.keys(r.local[route]).sort(),Object.keys(clients).sort());
		for(const [name,original] of Object.entries(clients))
		{
			const prior=old.named.rows[route][name];
			checkExchangeInstallReceipt(original,r.local[route][name]);
			for(const k of ["node","typed"])assert.deepEqual(original.node[k],prior.node[k]);
			for(const [kind,b] of Object.entries(original.browsers))for(const phase of ["first","relocated"])
			{
				for(const [eng,v] of Object.entries(b[phase]))assert.deepEqual(v.observations,prior.browsers[kind][phase][eng].observations);
			}
		}
		const changed=["component","runtime","receipt","declarations","core","main","identity","runtimeIdentity"].filter(k=>row[k]!==before[k]);
		return {route,earlier: before.component,repaired: row.component,changed};
	});
}
