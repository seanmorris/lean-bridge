/** @file Historical stock executions are installer controls, not repaired-release credit. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {fieldHosts,fieldRoutes,fieldTargets} from "./candidate-portable-owned-fields.mjs";
import {portableOwnedFieldKeys} from "./candidate-portable-owned-field-cells.mjs";
import {checkPortableResolver} from "./successor-portable-checked-resolution.mjs";
const hash=v=>sha256(canonicalJson(v));
export const portableOwnerOriginalHash="f57841e32c4f411a9b0e98e3ccb25f2cfa10b31f252ba501c8b2b4eddc53ef90";
/**
 * Read the original portable ownership producer.
 */
export function portableOwnerOriginal()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/portable-owned-fields.json",import.meta.url));assert.equal(sha256(raw),portableOwnerOriginalHash);const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(portableOwnedFieldKeys(r).length,10);return r;
}
/**
 * Verify actual named installs and original field programs on both floors and after real relocation.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param host - Downstream language or runtime profile.
 * @param stock - Results of the independently installed application.
 * @param receipt - Authenticated package receipt.
 * @param dependencies - Dependencies installed with the component.
 * @param authority - Independent producer and upload records.
 */
export function checkPortableOwnerStock(route,host,stock,receipt,dependencies,authority)
{
	assert.ok(fieldRoutes.includes(route)&&fieldHosts.includes(host));const pkg=receipt.packages.find(p=>p.target===fieldTargets[host]),caller=authority.callers[host].sha256;
	assert.deepEqual([stock.image,stock.scope,stock.route,stock.host,stock.receipt,stock.archive,stock.caller],["sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6","stock-installed-portable-claim-fields",route,host,hash(receipt),pkg.artifacts[0].sha256,caller]);
	assert.equal(stock.identities.length,2);for(const t of stock.identities)assert.match(t.sha256,/^[a-f0-9]{64}$/u);
	if(host==="python")assert.deepEqual(stock.identities.map(t=>t.version),["Python 3.11.18","Python 3.12.16"]);
	else if(host==="ruby")
	{assert.match(stock.identities[0].version,/^ruby 3\.3\.12 /u);assert.match(stock.identities[1].version,/^\d+\.\d+\.\d+$/u);}
	else
	{assert.match(stock.identities[0].version,/^rustc 1\.90\.0 /u);assert.match(stock.identities[1].version,/^cargo 1\.90\.0 /u);}
	assert.equal(stock.trials.length,host==="python"?2:1);const full=route.endsWith("-full"),checks=host==="rust"?(full?218:3):(full?219:5),expected="owned-checked-record-"+(full?"":"result-only-")+host+":"+checks+"\n";
	for(const [i,trace] of stock.trials.entries())
	{
		checkPortableResolver(pkg.name,{profile: host,trace,pkg,client: caller,bounds: caller,vendor: dependencies,version: host==="python"?["3.11.18","3.12.16"][i]:undefined,requires: host==="python"?['typing_extensions (<5,>=4.6); python_version < "3.12"']:undefined});
		assert.deepEqual(trace.observations,[false,true].map(relocated=>({relocated,outputs: [expected,expected]})));
		if(host!=="rust")assert.equal(trace.interpreter,stock.identities[i].sha256);
	}
}
/**
 * Validate all historical full/result-only controls without returning any repaired matrix cases.
 *
 * @param r - Installation evidence for the selected release.
 */
export function checkPortableOwnerControls(r)
{
	const old=portableOwnerOriginal();assert.deepEqual([r.schemaVersion,r.scope,r.product,r.original],[1,"stock-original-portable-claim-fields",corpusCandidate,portableOwnerOriginalHash]);assert.deepEqual(r.inputs,old.inputs);
	assert.deepEqual(r.origin,{...old.hosted,log: old.log,comparison: old.comparison});assert.deepEqual(Object.keys(r.routes).sort(),fieldRoutes);
	for(const route of fieldRoutes)
	{const v=r.routes[route],expected=old.trials[0].cases[route];assert.deepEqual(v.authority,old.inputs.routes[route]);assert.deepEqual(v.opened,old.packages[route]);assert.equal(hash(v.receipt),expected.receipt);
		assert.equal(hash(v.dependencies),route.endsWith("-full")?"73e5d31a1d4c84bb44a1ee53cdb566871dea8f68d20caae930aeb8a31cb2e890":"a35ff41031107907365a8bc49a05fccddee2864091df5f45b74b73059be5a5de");assert.deepEqual(Object.keys(v.hosts).sort(),fieldHosts);
		for(const host of fieldHosts)
		{const stock=v.hosts[host],facts=v.opened[host];checkPortableOwnerStock(route,host,stock,v.receipt,v.dependencies,v.authority);assert.equal(stock.archive,facts.archive);if(host!=="ruby")for(const t of stock.trials)assert.equal(t.inner,facts.inner);}
	}return r;
}
