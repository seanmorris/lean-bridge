/** @file Credit only jointly observed library positions on the required interpreter versions. */
import assert from "node:assert/strict";
import {pairedOraclePositions} from "./successor-oracle-intersection.mjs";

export const scriptedReceiptPins={
	"shop-ordinary-source": "07d6395fc43861d7b702697f1ca0e37100c518b55e5bb06296a95619a6fad549"
	, "shop-reviewed-ir": "3666a5e3f5121a18ff36edec506cdaf78cb49f7c2174ef38f2882918fe1f8726"
	, "telemetry-ordinary-source": "dc67639b0081c63839cb527db72463b3d66d784a0c4da5e7a315929f3299554b"
	, "telemetry-reviewed-ir": "e8448d95b6139deb26ff958860f1fc65414cf33ef5ee65192568c0e354ab857c"
};
/**
 * Bind the scripting clients to the same authenticated release as the two C-family clients.
 *
 * @param reports - Original Shop and Telemetry receipts, in that order.
 * @param native - Independently verified artifacts from those same producer jobs.
 * @param route - Exact author route shared by both clients.
 */
export function scriptedOracleClaims(reports,native,route)
{
	assert.deepEqual(reports.map(r=>r.library),["shop","telemetry"]);assert.equal(native.length,2);
	for(const [i,r] of reports.entries())
	{
		const n=native[i];assert.deepEqual([r.library,r.route,r.scope,r.python312],[n.library,route,"successor-scripted-oracle-primary-installations","not-observed"]);
		for(const k of ["product","verifier","hosted","receipt","model","source","oracle","route"])assert.deepEqual(r[k],n[k]);
		assert.deepEqual(Object.keys(r.installs).sort(),["python","ruby"]);
		for(const [host,x] of Object.entries(r.installs))
		{
			assert.deepEqual([x.host,x.version],[host,host==="ruby"?"3.3.12":"3.11.18"]);
			assert.ok(x.cases>0&&x.errors.length>0&&x.errors.length<x.cases);
			for(const h of [x.archive.sha256,x.caller,x.installer,x.observation,x.ir,x.runtime])assert.match(h,/^[a-f0-9]{64}$/u);
			for(const [id,witnesses] of Object.entries(x.positives))
			{
				const [p,,path]=id.split("/");assert.deepEqual([p,path],[host,route]);
				assert.ok(witnesses.length>0&&witnesses.every(w=>w.startsWith(r.library+"/")&&!x.errors.includes(w)));
			}
		}
	}
	const common=host=>[...pairedOraclePositions(...reports.map(r=>new Set(Object.keys(r.installs[host].positives))),route)].sort();
	return {ruby: common("ruby"),python311: common("python")};
}
