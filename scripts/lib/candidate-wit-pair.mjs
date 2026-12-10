/** @file Join the exact public Pair and duplicateSample deployments without promoting other record positions. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {meterUpload} from "./candidate-wit-meters-replay.mjs";

const prior="d7d4085675bdb749d1525b1a6ddacfcdcbdf1f72e1599f04850a14c2c773f733";
const pinned="446c84b2db264d7abbf54cf7406ef6b8b0ec164ff4c7b8e633da916dbfdd0487";
const source="f24b11e4c2286aeafac9f7fd372c4d219a0d969b720cb58d038820d20c6e9aa8";
const values={
	empty: ["54ecddae11a333dddccf28077a2898f87c2a84ca87189f543c1ed0bd2e21f6c9",101]
	, "canonical-one": ["1d33a89f5d11ecac854b9adf44f88aa55745bb8fe7ee5b0420cd26d9f1a36cd1",201]
	, carry64: ["7924c6eb51fe6bc4800ff6712b7ec89e849757a96583ba82344e789116d3caa4",503]
	, wide: ["61ffa29990754a6c7c3589d9e3ac2359b89dac20281c1153ffb9aff3e6e38e5b",607]
};
const failures={
	noncanonical: ["586c7f275a6ffea123c18e92098a8bdce36f60c49a509ed3fff566508d531a51","invalid WIT argument or conversion limit: lb-pair-make"]
	, "sample-sign": ["0d787590dcf3fc149c70d596b340fb94c68152294150c26d3a291becbdb54320","type mismatch in instance export `[method]pair.sample`\ntype mismatch with result type"]
	, "input-sign": ["6cc4c02822c02cd4a31247f2a2206d0dcc893ee2cbff2476a68e88562a2ca1a3","type mismatch in instance export `duplicate-sample`\ntype mismatch in function parameter `bytes`"]
};

/**
 * Check the locally executed guests against the authenticated hosted releases.
 *
 * @param v - Local replay of both installed launchers.
 * @param original - Original Meters producer, public IR and receipt identities.
 */
export function pairDeploymentIds(v,original)
{
	assert.deepEqual([v.scope,v.schemaVersion,v.candidate,v.upload,v.baseline,v.source,v.wasmTools],
		["relocated-wit-meter-values",1,original.candidate,meterUpload.digest.slice(7),prior,source,original.tools.wasmTools]);
	assert.deepEqual(Object.keys(v.routes).sort(),["ordinary","reviewed"]);
	for(const [name,route] of Object.entries(v.routes))
	{
		assert.deepEqual([route.archive,route.receipt],[original.routes[name].archive,original.routes[name].receipt]);
		assert.deepEqual(Object.keys(route.cases).sort(),[...Object.keys(values),...Object.keys(failures)].sort());
		for(const [id,[guest,value]] of Object.entries(values))assert.deepEqual(route.cases[id],{guest,value});
		for(const [id,[guest,message]] of Object.entries(failures))
		{
			const {diagnostic,...exit}=route.cases[id];assert.deepEqual(exit,{guest,exit: 1});
			assert.ok(diagnostic.includes(message),id);
			if(id!=="noncanonical")assert.match(diagnostic,/expected primitive `s8` found primitive `u8`/u);
		}
	}
	assert.deepEqual(v.routes.ordinary.cases,v.routes.reviewed.cases);
	return ["ordinary-source","reviewed-ir"].flatMap(p=>["wit-wasi/bytes/"+p+"/field","wit-wasi/bytes/"+p+"/parameter","wit-wasi/nat/"+p+"/field"]);
}

/**
 * Read both halves of the deployment witness. The named fields are not scalar function results.
 *
 * @param read - Evidence reader keyed by basename.
 */
export function readPairDeployment(read)
{
	const v=read("wit-pair-deployment"),o=read("wit-meters");
	assert.equal(sha256(o),prior);assert.equal(sha256(v),pinned);
	return pairDeploymentIds(JSON.parse(v),JSON.parse(o));
}
