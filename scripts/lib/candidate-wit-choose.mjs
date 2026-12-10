/** @file Scope the supplementary Workshop.choose deployment witness to the two typed positions it exercises. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {exchangeUpload} from "./candidate-wit-exchange-origin.mjs";

export const choosePin="55ead8e258777eff5c72310200a38d314ad0ce2ad4b2e3817287bcc85010ac73";
/**
 * Require the loader to identify the exact type mismatch in the public function.
 *
 * @param id - Negative caller case.
 * @param stderr - Shipped launcher's diagnostic.
 */
export function checkChooseRejection(id,stderr)
{
	assert.match(stderr,/type mismatch in instance export `choose`/u);
	if(id==="wrong-boolean")assert.match(stderr,/type mismatch in function parameter `yes`\nexpected primitive `u32` found primitive `bool`/u);
	else
	{
		assert.equal(id,"wrong-error");
		assert.match(stderr,/type mismatch with result type\ntype mismatch in err variant\nexpected primitive `s32` found primitive `u32`/u);
	}
}

// The original terminal run, both builds, the public IR and all twelve successful launches
// are checked by addWitExchangeCells before this supplemental witness is joined.
/**
 * Join a field-specific negative and an authenticated positive to each supported ID.
 *
 * @param v - Local replay of the original upload.
 * @param original - Original hosted producer and client records.
 */
export function chooseDeploymentIds(v,original)
{
	assert.deepEqual([v.schemaVersion,v.scope,v.candidate,v.upload],[1,"installed-wit-choose",original.candidate,exchangeUpload.digest.slice(7)]);
	assert.equal(v.baseline,"f945019e9fb594a293797f124f4927aa5e056bbcae67d535bb2b02497ce33b04");
	assert.deepEqual(Object.keys(v.routes).sort(),["ordinary","reviewed"]);
	for(const [route,x] of Object.entries(v.routes))
	{
		const p=original.client.packages[route];assert.deepEqual([x.archive,x.receipt,x.ir],[p.archive,p.receipt,p.publicIr]);
		assert.deepEqual(Object.keys(x.results).sort(),["original","wrong-boolean","wrong-error"]);
		assert.deepEqual(x.results.original,{guest: original.client.guests["exchange-0"],observation: 101});
		const negatives=[["wrong-boolean","c4ce40cc26336f7cde63bade14013d298db8e57a6bd3dac4eeeb5951e00f743a"]
			, ["wrong-error","7f1fc37ac2b1f78552fed9b9ccd2080f30bb3fd727bdc692e9eef7924aa6a57f"]];
		for(const [id,binary] of negatives)
		{
			const observed=x.results[id];assert.deepEqual([observed.exit,observed.guest],[1,binary]);
			checkChooseRejection(id,observed.diagnostic);
		}
	}
	assert.deepEqual(v.routes.ordinary.results,v.routes.reviewed.results);
	return ["ordinary-source","reviewed-ir"].flatMap(path=>["wit-wasi/bool/"+path+"/parameter","wit-wasi/result/"+path+"/result"]);
}

/**
 * Authenticate both halves of the join.
 *
 * @param read - Evidence reader keyed by basename.
 */
export function readChooseDeployment(read)
{
	const raw=read("wit-choose-deployment"),original=read("wit-exchange");
	assert.equal(sha256(raw),choosePin);
	const r=JSON.parse(raw);assert.equal(sha256(original),r.baseline);
	return chooseDeploymentIds(r,JSON.parse(original));
}
