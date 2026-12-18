/** @file Bind three delivery signatures per author route to the installed Workshop launcher checks. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {exchangeUpload} from "./candidate-wit-exchange-origin.mjs";
import {workshopOriginHash} from "./candidate-workshop-delivery-replay.mjs";

export const witDeliveryRevision="0de18b429bf0e8825d172b813d2f04733343545b";
const evidence="wit-delivery",pin={sha256: "5526f2bfab6347e3df434f53e8c56b8b23831f3c41ea5aebff74b32eb3a9ffa6",voComment: 6414};
const guests="c2c71d6805ef59e7eff51b52cc23ad9c4b8ca739115449415cb1a622f1bbf6f3";
const trap="wasm trap: wasm `unreachable` instruction executed";
const controls={
	"wrong-future-error": ["client!tag","client!settled",trap]
	, "wrong-future-import": ["type mismatch in instance export `reject`","type mismatch in future","expected primitive `s32` found primitive `u32`"]
	, "wrong-stream-error": ["client!terminal-error",trap]
	, "wrong-stream-import": ["type mismatch in instance export `finite`","type mismatch in stream","expected u32, found own"]
	, "missing-cancel": ["client!advance","cannot remove busy stream"]
	, "wrong-close-count": ["client!stats",trap]
	, "wrong-read-buffer": ["client!untouched",trap]
};
/**
 * Separate clean-shutdown observations from loader mismatches and deliberate guest traps.
 *
 * @param r - Local installed-replay report.
 * @param origin - Existing authenticated producer and independently reproduced package record.
 */
export function witDeliveryKeys(r,origin)
{
	assert.equal(sha256(canonicalJson(origin)),workshopOriginHash);
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.baseline,r.upload],[1,"installed-wit-task-stream-cancellation",corpusCandidate,workshopOriginHash,exchangeUpload.digest]);
	assert.deepEqual([origin.origin.upload,origin.origin.digest],[exchangeUpload.id,r.upload]);
	assert.deepEqual(Object.keys(r.routes).sort(),["ordinary","reviewed"]);
	for(const [route,v] of Object.entries(r.routes))
	{
		const p=origin.client.packages[route],t=v.results;
		assert.deepEqual([v.archive,v.receipt,v.ir],[p.archive,p.receipt,p.publicIr]);
		assert.equal(sha256(canonicalJson(Object.fromEntries(Object.entries(t).map(([id,entry])=>[id,entry.guest])))),guests);
		for(const [name,value] of Object.entries({future: 4294967295,stream: 2*2**32+1,cancel: 3*2**32+2}))
			assert.deepEqual(t[name],{guest: t[name].guest,observation: value});
		for(const [name,diagnostic] of Object.entries(controls))
			assert.deepEqual(t[name],{guest: t[name].guest,exit: 1,diagnostic});
	}
	assert.deepEqual(r.routes.ordinary.results,r.routes.reviewed.results);
	return ["ordinary-source","reviewed-ir"].flatMap(path=>["task","async-iterator","cancellation"].map(s=>"wit-wasi/"+s+"/"+path+"/signature"));
}
/**
 * Only credit the canonical, shipped launcher on the exact installed package.
 *
 * @param exact - Candidate positions accumulated so far.
 * @param ledger - Frozen candidate release ledger.
 * @param read - Receipt reader by basename.
 */
export function addWitDeliveryCells(exact,ledger,read)
{
	if(!ledger.witDelivery)return 0;
	assert.equal(ledger.candidate,corpusCandidate);assert.deepEqual(ledger.witDelivery,pin);
	assert.equal(ledger.witObjectExchange.sha256,workshopOriginHash);
	const raw=read(evidence);assert.equal(sha256(raw),pin.sha256);
	const keys=witDeliveryKeys(JSON.parse(raw),JSON.parse(read("wit-exchange")));
	for(const key of keys)assert.ok(!exact.has(key),key);
	for(const key of keys)exact.set(key,{evidence,voComment: pin.voComment});
	return keys.length;
}
