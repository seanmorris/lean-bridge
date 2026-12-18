/** @file Verify exact paired author builds and stock recursive WIT deployments before attributing any positions. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkRecursiveWitBuilds} from "./repaired-recursive-wit-builds.mjs";
import {checkRecursiveConsumers,recursiveConsumerImage} from "./repaired-recursive-wit-consumer.mjs";
import {recursiveWitPositions,repairedRecursiveWitLane,verifiedRecursiveWitPositions} from "./successor-recursive-wit-upload.mjs";
const historical="57402d96bad8d891c76323d4a92ee2af726acc9d19454dcfc8ca1cf5003856e3";
/**
 * Verify recursive WIT deployments and reject positions already supplied by other packages.
 *
 * @param prior - Previously verified producer and install evidence.
 * @param control - Independent control run on the original release.
 * @param raw - Unparsed bytes of the retained receipt.
 * @param occupied - Positions already credited by other release receipts.
 */
export async function installedRecursiveWitPositions(prior,control,raw,occupied)
{
	const old=await checkRecursiveInstallerControl(prior,control);assert.equal(sha256(raw),"aaf4322843635354744c253026e918babef21d3c4d608a74731345c2f83c84cf");
	const r=JSON.parse(raw);assert.deepEqual(r.hosted,{run: 49031120733,job: 150815101998,attempt: 1,upload: 16640922602,bytes: 128397377,digest: "sha256:b6ba41ef03e5b2e5599e25f68760a95e1550fe0f2a99fcb0015a32f54425643b",log: "3333dd0b7945fc25d7372aaccdec15848ad592a9884fb3e6f4080206cc4ad7ef"});
	assert.deepEqual(r.rows,old.rows);return checkRepairedRecursiveWit(r,old,occupied);
}
/**
 * Authenticate the previous WIT release and its independent installer control.
 *
 * @param prior - Previously verified producer and install evidence.
 * @param raw - Unparsed bytes of the retained receipt.
 */
export async function checkRecursiveInstallerControl(prior,raw)
{
	assert.equal(sha256(prior),historical);assert.equal(sha256(raw),"76fafccddc88c2ecdbeec0c6cef7073c9ce23f5b1a4e017680579f2ea4187de7");
	const old=JSON.parse(prior),{installs,image,scope,...copy}=JSON.parse(raw);await verifiedRecursiveWitPositions(old);
	assert.deepEqual([scope,image],["historical-recursive-wit-installer-control",recursiveConsumerImage]);
	const {scope: originalScope,...original}=old;assert.equal(originalScope,"successor-stock-recursive-wit");assert.deepEqual(copy,original);
	checkRecursiveConsumers(installs,old.rows);return old;
}
/**
 * Check both recursive WIT builds and their separate consumer executions.
 *
 * @param r - Receipt for the repaired release.
 * @param old - Original producer records for the same author routes.
 * @param occupied - Positions already credited by other release receipts.
 */
export async function checkRepairedRecursiveWit(r,old,occupied)
{
	const lane=repairedRecursiveWitLane,{product,harness,verifier,test,hashes,roots,rows,captures,hosted}=r;
	assert.deepEqual([r.scope,r.image,product,harness,verifier,test,hashes,hosted.run,hosted.job,hosted.attempt],
		["repaired-installed-recursive-wit",recursiveConsumerImage,lane.artifactProduct,old.harness,lane.verifier,old.test,old.hashes,lane.run,lane.job,1]);
	assert.match(hosted.digest,/^sha256:[0-9a-f]{64}$/u);assert.match(hosted.log,/^[0-9a-f]{64}$/u);
	assert.ok([hosted.upload,hosted.bytes].every(n=>Number.isSafeInteger(n)&&n>0));assert.ok(hosted.bytes<=lane.maxMiB*2**20);
	assert.equal(roots.length,2);assert.equal(new Set(roots).size,2);roots.forEach(x=>assert.match(x,/^[0-9a-f]{64}$/u));
	for(const hashes of [r.taps,r.reports])
	{assert.deepEqual(Object.keys(hashes).sort(),["first","second"]);Object.values(hashes).forEach(x=>assert.match(x,/^[0-9a-f]{64}$/u));}
	checkRecursiveWitBuilds(captures,rows);assert.equal(sha256(canonicalJson({product,harness,verifier,test,hashes,roots,rows,captures})),r.comparison);
	checkRecursiveConsumers(r.installs,rows);
	const ids=await recursiveWitPositions(rows);assert.deepEqual(ids,old.positions);assert.deepEqual(ids,r.positions);for(const id of ids)assert.ok(!occupied.has(id),id);return ids;
}
