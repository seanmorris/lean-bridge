/** @file Compare public sites and behavior while binding every package-specific digest to its own cold build. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {zendOwnerOrigin} from "./repaired-zend-owner-builds.mjs";
import {zendOwnerRepairReport} from "./zend-owner-context-audit.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const hash=v=>sha256(canonicalJson(v));
const semantic=(row,archiveKeys)=>Object.fromEntries(Object.entries(row).filter(([k])=>!archiveKeys.includes(k)));
/**
 * Match PHP-Wasm ownership sites across the original and repaired releases.
 *
 * @param prior - Original installed observations.
 * @param current - Repaired installed observations.
 * @param builds - Producer records corresponding to both releases.
 */
export function compareZendOwnerSites(prior,current,builds)
{
	const {accepted,shapes,proof}=current;
	let audit=null;
	if(accepted.candidate!==prior.accepted.candidate)
	{
		const bytes=readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/zend-owner-context-audit.json",import.meta.url));
		assert.equal(sha256(bytes),"24b8ec4108439bc4bb08362a6f98bb4c3b977e3f699376c06a6544fd4d277ec0");audit=JSON.parse(bytes);
		assert.deepEqual([prior.accepted.candidate,accepted.candidate,prior.accepted.producer.reportSha256,accepted.producer.reportSha256],
			[zendOwnerOrigin.candidate,workshopPackageProduct,audit.originalReport,audit.repairedReport]);assert.equal(audit.repairedReport,zendOwnerRepairReport);
	}
	assert.deepEqual([shapes.candidate,proof.candidate,shapes.accepted,proof.accepted,proof.shapes,shapes.originalReport],
		[accepted.candidate,accepted.candidate,hash(accepted),hash(accepted),hash(shapes),accepted.producer.reportSha256]);
	assert.deepEqual(shapes.callers,prior.shapes.callers);
	const routes=prior.accepted.producer.routes.map(r=>r.route);
	assert.deepEqual(Object.keys(builds).sort(),[...routes].sort());
	for(const [rows,original] of [[accepted.producer.routes,prior.accepted.producer.routes],[shapes.rows,prior.shapes.rows],[proof.rows,prior.proof.rows]])
	{
		assert.deepEqual(rows.map(r=>r.route),original.map(r=>r.route));
		assert.deepEqual(rows.map(r=>r.route).sort(),[...routes].sort());
	}
	for(const route of routes)
	{
		const byRoute=rows=>rows.find(r=>r.route===route),p=byRoute(accepted.producer.routes),s=byRoute(shapes.rows),f=byRoute(proof.rows);
		const {primary,peer}=builds[route],receipt=primary.receipt;
		if(audit)
		{
			const r=audit.rows[route];assert.deepEqual([byRoute(prior.shapes.rows).contexts,s.contexts,hash(builds[route].calls)],
				[r.before,r.after,r.calls],route+" audited context and public calls");
		}
		const archive=(role,ecosystem)=>{
			const matches=receipt.packages.filter(x=>x.role===role&&x.ecosystem===ecosystem);
			assert.equal(matches.length,1);assert.equal(matches[0].artifacts.length,1);return matches[0].artifacts[0];
		};
		assert.deepEqual([p.receiptSha256,s.receipt,f.receipt,s.peerReceipt,f.composer,f.npm,p.archiveBytes],
			[
				hash(receipt)
				, hash(receipt)
				, hash(receipt)
				, hash(peer.receipt)
				, archive("api","composer").sha256
				, archive("component","npm").sha256

				, receipt.packages.flatMap(x=>x.artifacts).reduce((total,a)=>total+a.bytes,0)]);
		for(const [row,original,packageFields] of [
			[p,byRoute(prior.accepted.producer.routes),["archiveBytes","receiptSha256"]]
			, [s,byRoute(prior.shapes.rows),audit?["receipt","peerReceipt","contexts"]:["receipt","peerReceipt"]]
			, [f,byRoute(prior.proof.rows),["receipt","composer","npm"]]
		])assert.deepEqual(semantic(row,packageFields),semantic(original,packageFields),route+" ownership API and behavior");
	}
}
