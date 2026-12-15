/** @file Accept the six synchronous iterator signatures only from their matching compiles and isolated lifecycle trials. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {signatureImage} from "./repaired-signature-applications.mjs";
import {checkIteratorCompiles,iteratorControl} from "./repaired-iterator-compiles.mjs";
import {nativeDialsVerdict} from "./candidate-native-dials-verdict.mjs";
import {dialsDeploymentVerdict} from "./candidate-wit-dials-verdict.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const sum=v=>sha256(canonicalJson(v)),targets=["c","cpp","wit-wasi"],routes=["ordinary","reviewed"];
/**
 * Match iterator lifecycle observations to the packages built for the selected suite.
 *
 * @param cert - Producer certificate for the selected packages.
 * @param apps - Execution results from the installed applications.
 */
function stock(cert,apps)
{
	assert.deepEqual([apps.schemaVersion,apps.product,apps.hosted,apps.producer,apps.image,apps.observer,apps.wasmTools],[
		1,cert.candidate,cert.hosted,sum(cert),signatureImage

		, "648ed9ebac9be7ef5c394e8e688ddcaba683f30db776f14fd56e175adbcd02b4"
		, "ab280f26f95e2769d36a2f0bd8d5fa46f35a2b699010c00dd0214118cf7dc30f"]);
	assert.deepEqual(apps.records.map(r=>[r.target,r.route]),targets.flatMap(t=>routes.map(r=>[t,r])));
	for(const [i,r] of apps.records.entries())
	{
		const {target,route,archive,receipt,caller,providers}=cert.installations[i],wit=target==="wit-wasi",expected=(wit?cert.wit:cert.native[target]).first[route];
		assert.deepEqual(r,{target,route,archive,receipt,observation: expected});
		assert.equal(r.observation.caller,caller);
		for(const st of wit?[expected.initial,expected.relocated,expected.occupied,expected.relinked]:[expected.buildTree,...["installed","relocated","occupied"].flatMap(s=>Object.values(expected[s]))])
			assert.deepEqual(st.selected,providers);
	}
}
/**
 * Join iterator compiler records to independent lifecycle observations.
 *
 * @param controlBytes - Original installation control, before decoding and verification.
 * @param p - Build and package records for the repaired release.
 * @param apps - Execution results from the installed applications.
 * @param existing - Positions already credited by other release receipts.
 */
export async function repairedIteratorCases(controlBytes,p,apps,existing)
{
	const old=await iteratorControl();assert.equal(sha256(controlBytes),"b715d5d1930cb531ed3390bd2242eb3fbffb4729c6365fd9cb7d4cab67964815");
	const control=JSON.parse(controlBytes);stock(old,control);
	assert.deepEqual([p.candidate,p.verifier,p.hosted],[
		workshopPackageProduct,"89615cc1b5868b92012eaea469d014b9dbcbc165",{
			artifact: 16653243011,attempt: 1,bytes: 323827202
			, digest: "sha256:156d92d868537d1fc0c6280abafafa7bc08b2fe9b39fc3cfefeaa75c10acec97"
			, job: 150908398668
			, logSha256: "6542c732cb22f80d1654ed8cf9fd489cc60938bd80bd3af8a1aeb38189d23807"
			, run: 49059792837}
	]);
	assert.equal(p.captureHash,checkIteratorCompiles(p.authors,p.installations,old));assert.deepEqual(p.installations,old.installations);
	for(const target of targets)assert.equal(sum(p.authors[target]),p.pins[target+"/author.json"]);
	assert.deepEqual(nativeDialsVerdict({c: p.authors.c,cpp: p.authors.cpp},p.native,true),{status: "passed",failures: []});
	assert.deepEqual(dialsDeploymentVerdict(p.authors["wit-wasi"],p.wit,true),{status: "passed",blocked: []});
	assert.deepEqual(p.native,old.native);assert.deepEqual(p.wit,old.wit);stock(p,apps);assert.deepEqual(apps.records,control.records);
	const ids=targets.flatMap(t=>routes.map(r=>t+"/iterator/"+(r==="ordinary"?"ordinary-source":"reviewed-ir")+"/signature")).sort();
	assert.deepEqual(p.positions,ids);assert.deepEqual(old.positions,ids);for(const id of ids)assert.ok(!existing.has(id),id);return ids;
}
/**
 * Authenticate the installed iterator SDK receipt before counting signatures.
 *
 * @param bytes - Read the retained receipt bytes by name.
 * @param existing - Positions already credited by other release receipts.
 */
export async function installedIteratorSdks(bytes,existing)
{
	const raw=await bytes("iterator-sdks.json");assert.equal(sha256(raw),"8926055ebc12d01ffa933f83ab7543e89f4c6a42ef5b0b48ea387d7ca184ad8d");const r=JSON.parse(raw);
	const ids=await repairedIteratorCases(canonicalJson(r.previousStock),r.producer,r.apps,existing);assert.deepEqual(ids,r.positions);return ids;
}
