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

/**
 * Require the unsigned value and type checks on each relocated package. Check the
 * older guest separately so the observed UInt32 maximum cannot be a new constant oracle.
 *
 * @param v - Signedness replay of both installed packages.
 * @param original - Workshop producer with independently reproduced packages.
 * @param immediate - Earlier authenticated consumer that exercised these same boxes.
 */
export function u32DeploymentIds(v,original,immediate)
{
	assert.deepEqual([v.schemaVersion,v.scope,v.candidate,v.upload,v.baseline,v.fixture],[1,"relocated-workshop-uint32",original.candidate,exchangeUpload.digest,workshopOriginHash,immediate.fixture]);
	assert.deepEqual(Object.keys(v.routes).sort(),["ordinary","reviewed"]);
	const expected={
		"high-bit": "0b329a212bb97b9e596d424d110767c6b8bba5d0745e4daeaac1e8838bd59cf1"
		, "signed-parameter": "ef8fc6e8566f1604595f67a4323286fe2b1152ad5fd3f648834a23f82e0b9627"
		, "signed-result": "e8c1c22260d700b1345b8e757bfd73c54e7ee92bc15f35adbc09e257c857fdc3"
		, "wrong-bits": "11487dfbcff02043d7d5d7ef12489500a01f83bc9141ccde43e91167689b8ea8"
	};
	for(const [route,x] of Object.entries(v.routes))
	{
		const pkg=original.client.packages[route],r=x.results;
		assert.deepEqual([x.archive,x.receipt,x.ir],[pkg.archive,pkg.receipt,pkg.publicIr]);
		assert.deepEqual(Object.keys(r).sort(),[...Object.keys(expected),"maximum"].sort());
		assert.deepEqual(r.maximum,immediate.routes[route].results.original);assert.equal(r.maximum.observation,0xffffffff);
		assert.deepEqual(r["high-bit"],{guest: expected["high-bit"],observation: 0x80000000});
		for(const id of ["signed-parameter","signed-result","wrong-bits"])
		{
			const {diagnostic,...rest}=r[id];assert.deepEqual(rest,{exit: 1,guest: expected[id]});
			if(id==="wrong-bits")assert.match(diagnostic,/code!eq[\s\S]*wasm trap: wasm `unreachable` instruction executed/u);
			else
			{
				assert.ok(diagnostic.includes("type mismatch in instance export `update`"));
				assert.ok(diagnostic.includes(id==="signed-parameter"?"type mismatch in function parameter `value`":"type mismatch with result type"));
				assert.ok(diagnostic.includes("expected primitive `s32` found primitive `u32`"));
			}
		}
	}
	assert.deepEqual(v.routes.ordinary.results,v.routes.reviewed.results);
	return ["ordinary-source","reviewed-ir"].flatMap(route=>["parameter","result"].map(p=>"wit-wasi/uint32/"+route+"/"+p));
}

/**
 * Read original and supplemental receipts without widening the earlier scalar witness.
 *
 * @param read - Reader of named receipt bytes.
 */
export function readU32Deployment(read)
{
	const raw=read("wit-uint32-deployment"),o=read("wit-exchange"),i=read("wit-immediate");
	assert.equal(sha256(raw),"39aa706b15ce4497755e9542b8410aac694fbb0cd8dd71f26208a72699d2fe3a");assert.equal(sha256(o),workshopOriginHash);
	const v=JSON.parse(raw);assert.equal(v.immediate,sha256(i));return u32DeploymentIds(v,JSON.parse(o),JSON.parse(i));
}
