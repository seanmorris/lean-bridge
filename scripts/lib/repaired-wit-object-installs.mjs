/** @file Check the repaired Wasmtime deployment against its own upload and the original application contracts. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkWitObjectRoots} from "./repaired-wit-object-builds.mjs";
import {repairedWitObjectLane as lane} from "./successor-wit-object-lane.mjs";
import {witObjectReportPositions} from "./successor-wit-object-reports.mjs";
const historical="53161fca7896c0ad59c09942189a1d108ca58ae1cff23e685d635654e6e8262a";
const original={run: lane.run,job: lane.job,attempt: 1,id: 16637691967,bytes: 305309470,digest: "sha256:3c021b7b5435f794aecdf53550d7c6d421cad3f355ebdb16afdecd884e6adc86",log: "cf9be770e66344018e012d8c6b90b31b9f7cb30c792e58785dd30c2264ede3ec"};
/**
 * Reconcile all five reconstructed packages with the actual moved applications, including the Gauge peer.
 *
 * @param name - Exchange or meters application.
 * @param suite - Unmodified author, independent consumer, and SDK reassembly observations.
 * @param mode - Exact product being checked (historical control or repaired release).
 */
export async function checkWitInstalls(name,suite,mode)
{
	const {archives,author,client,independent,positions}=suite;
	assert.equal(independent,sha256(canonicalJson(client)));
	assert.deepEqual(positions,await witObjectReportPositions(name,author,author,client,client,mode));
	assert.deepEqual(Object.keys(archives).sort(),Object.keys(author.rows).sort());
	for(const [route,r] of Object.entries(author.rows))
	{
		const a=archives[route],p=client.packages[route];
		assert.deepEqual([a.tree,a.archive,a.receipt],[r.tree,r.archive,r.receipt]);
		assert.deepEqual([a.archive,a.receipt],[p.archive,p.receipt]);
		assert.ok(Number.isSafeInteger(a.members)&&a.members>0);
		if(name==="exchange")assert.equal(a.members,p.verifiedMembers+1);
		else assert.equal(a.hostDomain,p.hostDomain);
		for(const k of ["domainLibrary","inner","runtime","api"])assert.match(a[k],/^[a-f0-9]{64}$/u);
		assert.match(a.hostDomain,/^liblb_wit_wasi_host_domain_[a-f0-9]{64}\.so$/u);
	}
	for(const k of ["runtime","domainLibrary","hostDomain"])assert.equal(new Set(Object.values(archives).map(a=>a[k])).size,1);
	return positions;
}
/**
 * Historical comparisons do not themselves qualify any current position.
 *
 * @param previous - Exact earlier upload receipt from the supported Workshop and Meters provenance chain.
 * @param current - Fresh archive reassemblies plus independent installations of the repair.
 * @param occupied - Other verified matrix cells on the repaired product.
 */
export async function repairedWitObjectPositions(previous,current,occupied)
{
	assert.equal(sha256(previous),historical);const old=JSON.parse(previous),now=JSON.parse(current);
	assert.deepEqual([now.scope,now.product,now.verifier,now.hosted],["exact-repaired-installed-wit-objects",lane.artifactProduct,lane.verifier,original]);
	assert.deepEqual([now.tools.run,now.tools.attempt,now.tools.candidate,now.tools.verifier],[String(lane.run),"1",lane.artifactProduct,lane.verifier]);
	for(const key of ["sdk","wasmTools","lean"])assert.equal(now.tools[key],old.tools[key]);
	assert.deepEqual(Object.keys(now.suites).sort(),["exchange","meters"]);
	const roots=[],positions=[];
	for(const name of ["exchange","meters"])
	{
		const before=old.suites[name],after=now.suites[name],baseline=await checkWitInstalls(name,before,"--successor");
		assert.deepEqual(await checkWitInstalls(name,after,"--repair"),baseline);positions.push(...baseline);
		roots.push(...checkWitObjectRoots(name,after.captures,[after.author.rows,after.author.rows]));
		assert.deepEqual(after.client.guests,before.client.guests);assert.deepEqual(after.client.cases,before.client.cases);
	}
	assert.equal(new Set(roots).size,20);assert.deepEqual(positions.sort(),now.positions);assert.deepEqual(positions,old.positions);
	assert.equal(new Set(positions).size,22);for(const p of positions)assert.ok(!occupied.has(p),p);
	return positions;
}
