/** @file Qualify only the WIT callback parameter from the frozen Workshop handoffs. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {exchangeUpload} from "./candidate-wit-exchange-origin.mjs";

const pin="b94ba902e83420df73f8a2caf6de55d7303949afa448d0c088466c3a4d75dbb6",originPin="f945019e9fb594a293797f124f4927aa5e056bbcae67d535bb2b02497ce33b04";
const adapters={echo: "64d5e1b1eb4519539dda29c72047bcac4076c31a22947be95b97abb92d50dfa9",swap: "cb443935197f061fad93779a7f787af3cf7edab0b9bd3d0bbd520b7e326e4f7b"};
const consumers={
	echo: "d4c1e9a0399d6ecb2b126a8e3488e07f710108bbaac15e1e8e3f3d341e99f246"
	, swap: "ce93fe7cde19fd0222ed8320fc29adb7ec0c53ba8918d8a461d292fe7b9fe483"
	, "wrong-count": "57f50c5a2e2b43380800f0d61217c5e88e159b35e0b464a441a98d209567c84f"
	, "wrong-type": "5a4e6bdcfd1121e1588880d1ab40f3e739ebcae63df0c1921ed8049f06ebac1f"
};
/**
 * Validate both routes and their independent positive and negative controls.
 *
 * @param r - Exact-package replay receipt.
 * @param origin - Authenticated original CI evidence.
 */
export function witCallbackIds(r,origin)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.upload,r.baseline,r.wasmTools],
		[1,"relocated-wit-host-callback-parameter",origin.candidate,exchangeUpload.digest,originPin,origin.tools.wasmTools]);
	assert.deepEqual(Object.keys(r.routes).sort(),["ordinary","reviewed"]);
	for(const [route,v] of Object.entries(r.routes))
	{
		const ref=origin.client.packages[route];assert.deepEqual([v.archive,v.receipt,v.ir],[ref.archive,ref.receipt,ref.publicIr]);
		assert.deepEqual(Object.keys(v.cases).sort(),Object.keys(consumers).sort());
		for(const [key,x] of Object.entries(v.cases))
		{
			assert.equal(x.consumer,consumers[key]);assert.equal(x.adapter,adapters[key==="swap"?"swap":"echo"]);
			if(["echo","swap"].includes(key))assert.deepEqual(x,{consumer: consumers[key],adapter: adapters[key],output: key==="echo"?"101":"202"});
			else
			{
				assert.deepEqual(Object.keys(x).sort(),["adapter","consumer","diagnostic","exit"]);assert.equal(x.exit,1);
				const markers=key==="wrong-count"?["code!verify-observations","wasm trap: wasm `unreachable` instruction executed"]
					: ["type mismatch in instance export `relay`","type mismatch in function parameter `f`","resource types are not the same"];
				for(const m of markers)assert.ok(x.diagnostic.includes(m),m);
			}
		}
	}
	assert.deepEqual(r.routes.ordinary.cases,r.routes.reviewed.cases);
	return ["ordinary-source","reviewed-ir"].map(route=>"wit-wasi/callback/"+route+"/parameter");
}

/**
 * Read the locked evidence; it supplements deployment, not installed-behavior coverage.
 *
 * @param read - Named evidence reader.
 */
export function readWitCallbackDeployment(read)
{
	const raw=read("wit-callback-deployment"),base=read("wit-exchange");
	assert.equal(sha256(raw),pin);assert.equal(sha256(base),originPin);
	return witCallbackIds(JSON.parse(raw),JSON.parse(base));
}
