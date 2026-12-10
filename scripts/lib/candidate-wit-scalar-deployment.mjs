/** @file Join the installed Workshop scalar caller to the original producer; preserve the earlier Meters byte-input witness. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {exchangeUpload} from "./candidate-wit-exchange-origin.mjs";
import {workshopOriginHash} from "./candidate-workshop-delivery-replay.mjs";

const pin="9d7ddd64a6ad04bad89337136b68feade4c1bbdabf1c00a54c7c15b3a2f54a2e";
const guests="d3112be3adc2615ed63c09d1947bb4b98f294233da816e091538b69cd60af830";
const success={empty: 0,maximum32: 17041931,positive: 51122699,wide: 119287326};
const trap="wasm trap: wasm `unreachable` instruction executed";
const failures={
	"int-padding": ["invalid WIT argument or conversion limit: shift"]
	, "malformed-utf8": ["invalid utf8 encoding"]
	, "nat-padding": ["invalid WIT argument or conversion limit: natural"]
	, "negative-zero": ["invalid WIT argument or conversion limit: shift"]
	, "wrong-sign": ["client!eq",trap]
	, "wrong-natural-result": ["type mismatch in instance export `natural`","expected primitive `s32` found primitive `u32`"]
	, "wrong-byte-result": ["type mismatch in instance export `bytes`","expected primitive `s8` found primitive `u8`"]
	, "wrong-byte-content": ["client!eq","client!check",trap]
	, "wrong-text-content": ["client!eq","client!check",trap]
};

/**
 * Validate both relocated executions, including boundary calls and deliberate failures, before returning any positions.
 *
 * @param r - Compact replay of the downstream scalar applications.
 * @param original - Independently reproduced original Workshop package identities.
 */
export function scalarDeploymentIds(r,original)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.upload,r.baseline],[1,"relocated-workshop-scalars",original.candidate,exchangeUpload.digest,workshopOriginHash]);
	assert.deepEqual(Object.keys(r.routes).sort(),["ordinary","reviewed"]);
	for(const [route,v] of Object.entries(r.routes))
	{
		const p=original.client.packages[route];assert.deepEqual([v.receipt,v.archive,v.ir],[p.receipt,p.archive,p.publicIr]);
		assert.deepEqual(Object.keys(v.results).sort(),[...Object.keys(success),...Object.keys(failures)].sort());
		const binaries={};
		for(const [k,{guest,...rest}] of Object.entries(v.results))
		{
			binaries[k]=guest;
			assert.deepEqual(rest,Object.hasOwn(success,k)?{observation: success[k]}:{exit: 1,diagnostic: failures[k]},route+"/"+k);
		}
		assert.equal(sha256(canonicalJson(binaries)),guests);
	}
	return ["ordinary-source","reviewed-ir"].flatMap(route=>["nat","int","string","bytes"].flatMap(shape=>
		(shape==="bytes"?["result"]:["parameter","result"]).map(pos=>["wit-wasi",shape,route,pos].join("/"))));
}

/**
 * Pin both producer and replay files before accepting deployment evidence.
 *
 * @param read - Reader for verified receipt names.
 */
export function readScalarDeployment(read)
{
	const r=read("wit-scalar-deployment"),o=read("wit-exchange");
	assert.equal(sha256(r),pin);assert.equal(sha256(o),workshopOriginHash);
	return scalarDeploymentIds(JSON.parse(r),JSON.parse(o));
}
