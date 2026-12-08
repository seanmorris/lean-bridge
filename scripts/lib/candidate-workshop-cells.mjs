/** @file Admit the publicly witnessed application-object crossings, not all operations on a resource. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {fiveProducers} from "./candidate-five-origin.mjs";
import {workshopTrees} from "./candidate-workshop-handoff.mjs";
import {checkWorkshopObjectsBrowser,workshopPlacements,workshopReview} from "./candidate-workshop-objects.mjs";

const name="npm-workshop-objects",hash=x=>assert.match(x,/^[a-f0-9]{64}$/u);
/**
 * Admit only the exact successful upload after the separate source, package and relocated client replay.
 *
 * @param exact - Previously qualified release positions.
 * @param ledger - Content-addressed receipt and VO admission record.
 * @param read - Compact evidence reader.
 */
export function addWorkshopObjectCells(exact,ledger,read)
{
	const pin=ledger.npmWorkshopObjects;if(!pin) return 0;
	const raw=read(name),r=JSON.parse(raw),h=r.hosted,p=fiveProducers[name];
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(pin.sha256,sha256(raw));assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([ledger.candidate,r.candidate,r.verifier,r.schemaVersion,r.scope],[corpusCandidate,corpusCandidate,p.verifier,1,"installed-"+name]);
	assert.deepEqual([h.run,h.job,h.attempt,h.conclusion,h.upload,h.digest],[p.run,p.job,1,"success",pin.upload,pin.digest]);
	assert.ok(Number.isSafeInteger(h.upload) && h.upload>0 && Number.isSafeInteger(h.bytes) && h.bytes>0 && h.bytes<=64*1024**2);
	assert.match(h.digest,/^sha256:[a-f0-9]{64}$/u);hash(r.toolchain.compiler);
	assert.equal(r.log,"9067b1c213c1b3b085f1966e51cb7559e7b37e71fa531ad5c67b56f3f4e40d14");
	assert.equal(r.comparison,"67c900847c8313c18cd2931ae06240f8fc56fb3451b8c6caccbaba198aa1476e");
	assert.match(r.toolchain.node,/^v22\.\d+\.\d+$/u);
	for(const ver of [r.toolchain.typescript,r.toolchain.playwright]) assert.match(ver,/^\d+\.\d+\.\d+$/u);
	assert.equal(sha256(canonicalJson(r.sources)),"8334fbc9344629c168ca14c78ca1e965a24b8c9d49aa59aa59d39a3d2bc706b8");
	assert.deepEqual(r.rows.map(x=>x.route),["ordinary","reviewed"]);const keys=[];
	for(const row of r.rows)
	{
		const route=row.route==="ordinary"?"ordinary-source":"reviewed-ir";
		assert.deepEqual([row.sourceTree,row.review],[workshopTrees[row.route],row.route==="ordinary"?null:workshopReview]);
		for(const k of ["receipt","binding","component","runtime","runtimeIdentity","identity","core","main","compiler","publicIr","declarations","sdk","observations"]) hash(row[k]);
		assert.deepEqual(row.contract,{hostObject: "host:meter.Box",callback: "bridge:Retained_host3_Box_to_host3_Box",placements: workshopPlacements});
		assert.deepEqual(Object.keys(row.engines).sort(),["chromium","firefox","webkit"]);
		for(const {version,observations} of Object.values(row.engines))
		{assert.match(version,/^\d+(?:\.\d+)+$/u);checkWorkshopObjectsBrowser(observations);}
		const {replay}=row;assert.equal(replay.relocated,true);hash(replay.emitted);
		assert.deepEqual([replay.node,replay.typed],[row.engines.chromium.observations.page,row.engines.chromium.observations.page]);
		for(const profile of npmContractProfiles) for(const pos of workshopPlacements.map(p=>p.split("/")[1])) keys.push([profile,"host-object",route,pos].join("/"));
	}
	const [a,b]=r.rows;
	for(const k of ["receipt","sourceTree","component","identity"]) assert.notEqual(a[k],b[k]);
	for(const k of ["runtime","runtimeIdentity","main","sdk"]) assert.equal(a[k],b[k]);
	assert.equal(new Set(keys).size,40);assert.ok(keys.every(k=>!exact.has(k)));
	for(const k of keys) exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
