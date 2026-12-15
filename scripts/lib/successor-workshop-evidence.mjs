/** @file Bind the paired deployment runs to each original SDK, not just to names of passing jobs. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPins} from "./successor-workshop-contract.mjs";
import {workshopBuilder,workshopOutput,workshopSdk} from "./successor-workshop-sdk.mjs";
import {checkValueTrial,valuesProduct as product} from "./successor-native-values.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const hosts=["c","cpp"],passes=["first","second"],authors=["ordinary","reviewed"],routes=["ordinary","peer","reviewed"];
const hash=v=>sha256(canonicalJson(v));
/**
 * Recover both build witnesses and the actual packaged files each downstream program must initialize.
 *
 * @param root - The authenticated producer upload.
 * @param events - Authenticated build log.
 * @param options - Optional repaired build checks.
 * @param options.repairedVerifier - Revision that verified the repaired release.
 * @param options.onSdk - Inspect each SDK as its archive is opened.
 */
export async function workshopBuildFacts(root,events,{repairedVerifier,onSdk}={})
{
	const raw=await readFile(join(root,"comparison.json")),data=JSON.parse(raw),{roots,rows}=data;
	assert.equal(raw.toString(),canonicalJson({
		roots
		, rows
		, product: repairedVerifier?workshopPackageProduct:product
		, verifier: repairedVerifier??workshopBuilder.verifier
		,
		...repairedVerifier?{captures: data.captures,pairs: data.pairs}:{}}));
	assert.equal(roots.length,12);assert.equal(new Set(roots).size,12);for(const h of roots)assert.match(h,/^[0-9a-f]{64}$/u);
	const sdks=[],lines=[];assert.equal(rows.length,6);
	for(const pass of passes)
	{
		let i=0;
		for(const host of hosts)for(const route of routes)
		{
			const sdkInfo=await workshopSdk(root,host,route,pass),{record,manifest,manifestSha256}=sdkInfo,{library,hostDomain}=manifest;
			const names=[library,hostDomain,"liblean_bridge_native.so","libleanshared.so"];
			const selected=Object.fromEntries(names.map(n=>[n,manifest.files["lib/"+n].sha256]));
			const sdk={manifest: manifestSha256,library,domain: hostDomain,selected};
			assert.deepEqual(record,rows[i]);if(pass==="first")
			{sdks.push(sdk);onSdk?.(sdkInfo);}else assert.deepEqual(sdk,sdks[i]);
			lines.push(["verified",pass,host,route,record.archive.sha256].join(" "));i++;
		}
	}
	assert.deepEqual(events.filter(l=>/^verified (?:first|second) /u.test(l)),lines);
	return {roots,rows,sdks};
}
/**
 * One parameter and one result per author and language, regardless of the number of builds and link orders.
 *
 * @param build - Independently verified original package facts.
 * @param result - Downstream observation upload.
 */
export function workshopPositions(build,result)
{
	const {rows,sdks,roots}=build,{pairs,origin,compilers}=result;
	assert.equal(result.product,product);assert.deepEqual(result.rows,rows);
	assert.equal(origin.comparison,hash({product,verifier: workshopBuilder.verifier,rows,roots}));
	assert.deepEqual([origin.run,origin.job,origin.verifier],[workshopBuilder.run,workshopBuilder.job,workshopBuilder.verifier]);
	assert.deepEqual(Object.keys(compilers).sort(),hosts);for(const h of hosts)
	{
		const c=compilers[h];assert.equal(c.command,"/usr/bin/"+(h==="c"?"cc":"c++"));assert.match(c.version,/^\d+\.\d+(?:\.\d+)?$/u);assert.match(c.sha256,/^[0-9a-f]{64}$/u);
	}
	assert.equal(pairs.length,16);assert.equal(rows.length,6);assert.equal(sdks.length,6);let i=0;const ids=new Set();
	for(const pass of passes)for(const host of hosts)for(const route of authors)
	{
		const index=rows.findIndex(r=>r.host===host&&r.route===route),px=rows.findIndex(r=>r.host===host&&r.route==="peer");
		const r=rows[index],p=rows[px],m=sdks[index],peer=sdks[px];
		assert.equal(m.domain,peer.domain);assert.equal(r.runtime,p.runtime);assert.notEqual(m.library,peer.library);
		for(const n of [m.domain,"liblean_bridge_native.so","libleanshared.so"])assert.equal(m.selected[n],peer.selected[n]);
		const selected={...m.selected,...peer.selected},libraries=Object.keys(selected).sort();assert.equal(libraries.length,5);
		const row={profile: host,caller: workshopPins[host].caller,binding: r.binding,archive: r.archive,receipt: r.receipt,manifest: m.manifest,checks: 1,stdout: sha256(workshopOutput[host]),libraries};
		for(const order of [["workshop","peer"],["peer","workshop"]])
		{
			const pair=pairs[i++];assert.deepEqual([pair.pass,pair.host,pair.route,pair.order,pair.row,pair.selected,pair.peer,pair.peerManifest],[pass,host,route,order,row,selected,p.receipt,peer.manifest]);
			checkValueTrial(pair.trial,row,"workshop",selected);const {buildTree,installed,relocated,reoccupied}=pair.trial;
			for(const o of [buildTree,...[installed,relocated,reoccupied].flatMap(stage=>[stage.pkg,stage.config])])
			{
				assert.deepEqual(o.selected,selected);assert.deepEqual(o.initialized,Object.values(o.providers).sort());
				assert.deepEqual(o.componentOrder,order.map(n=>n==="peer"?peer.library:m.library));
			}
		}
		for(const site of ["parameter","result"])ids.add([host,"host-object",route==="ordinary"?"ordinary-source":"reviewed-ir",site].join("/"));
	}
	assert.equal(ids.size,8);return [...ids].sort();
}
