/** @file Compare old and new installed public behavior, separately from the identity of each new archive. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {signatureReceiptInputs} from "./repaired-npm-signature-inputs.mjs";
import {signatureClaims} from "./successor-npm-signature-claims.mjs";
import {npmSignatureInventory} from "./successor-npm-signature-inventory.mjs";
export const signatureBaseline="1f10e0a4808b33c622a80b6e813966d9eff8c7253939a35468274d397ca1d6f8";
/**
 * Check historical controls without attributing their runs to the repaired release.
 *
 * @param r - Reinstalled earlier package.
 * @param old - Authenticated earlier dual-route receipt.
 */
export function checkSignatureControl(r,old)
{
	assert.deepEqual([r.suite,r.inputs],[old.suite,signatureReceiptInputs(old.suite,old)]);
	assert.deepEqual([r.scope,r.parent,r.upload],["historical-named-npm-signature-controls",signatureBaseline,old.hosted.upload]);
	assert.equal(r.replays.length,2);for(const [i,local] of r.replays.entries())
	{
		const ref=(old.rows??old.routes)[i],n=ref.node??ref.named.profiles["node-javascript"];
		assert.deepEqual([local.route,local.receipt,local.node,local.ts,local.installed],[ref.route??ref.path,ref.receipt,n.observation,ref.typed.result,n.resolved]);
		assert.match(local.localNode,/^v22\.\d+\.\d+$/u);assert.deepEqual(local.browserPhases,{"browser-javascript": 9,"browser-react": 30,"browser-worker": 12});
	}
}
/**
 * Require two complete named application restores and all three browsers before attributing a host position.
 *
 * @param prior - Original five-suite bundle from the earlier product.
 * @param r - Repaired archive, install replay and verified hosted browser observations.
 */
export function compareSignatureDeliveries(prior,r)
{
	assert.equal(sha256(prior),signatureBaseline);const old=JSON.parse(prior);assert.deepEqual(npmSignatureInventory(old.suites),old.positions);
	const previous=old.suites[r.suite],ids=signatureClaims(r,true);assert.deepEqual(ids,previous.positions);assert.notEqual(r.hosted.upload,previous.hosted.upload);
	assert.equal(r.inputs,signatureReceiptInputs(r.suite,r));assert.equal(r.inputs,signatureReceiptInputs(r.suite,previous));
	const rows=r.rows??r.routes,baseline=previous.rows??previous.routes,changed=[];
	for(const [i,n] of rows.entries())
	{
		const o=baseline[i],route=n.route??n.path,node=x=>x.node??x.named.profiles["node-javascript"];
		assert.equal(o.route??o.path,route);assert.deepEqual([n.sourceTree,n.positions,n.contract??null,n.typed.sourceSha256,n.typed.result,node(n).observation],[o.sourceTree,o.positions,o.contract??null,o.typed.sourceSha256,o.typed.result,node(o).observation]);
		assert.deepEqual(node(n).resolved.direct,node(o).resolved.direct);assert.deepEqual(Object.keys(node(n).resolved.packages).sort(),Object.keys(node(o).resolved.packages).sort());
		const keys=["binding","ir","declarations","component","runtime","receipt","wasm","core","runtimeIdentity"];
		changed.push({route,earlier: o.receipt,repaired: n.receipt,changed: keys.filter(k=>canonicalJson(o[k])!==canonicalJson(n[k])).sort()});
	}
	return changed;
}
