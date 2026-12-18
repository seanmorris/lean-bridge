/** @file Join exact, relocated public results only: a Lean closure from Meters and a UInt64 counter from Jobs. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {exchangeUpload} from "./candidate-wit-exchange-origin.mjs";
import {meterUpload} from "./candidate-wit-meters-replay.mjs";

const closure="wit-closure-deployment",counter="wit-uint64-deployment";
const pins={
	[closure]: "0ea124dc8c6d6155bdb40f28e0fd7ab259c34b9ba5baf891ec630aa506bd82d5"
	, [counter]: "64ca7a0bb63c7952a6ab6076aaf013b2e30448ff8ed74244a926febdab852e77"
	, "wit-meters": "d7d4085675bdb749d1525b1a6ddacfcdcbdf1f72e1599f04850a14c2c773f733"
	, "wit-exchange": "f945019e9fb594a293797f124f4927aa5e056bbcae67d535bb2b02497ce33b04"
	, "wit-delivery": "5526f2bfab6347e3df434f53e8c56b8b23831f3c41ea5aebff74b32eb3a9ffa6"
};
const trap="wasm trap: wasm `unreachable` instruction executed";
const rejects=(c,guest,...markers)=>{
	assert.equal(c.guest,guest);assert.equal(c.exit,1);
	for(const m of markers)assert.ok(c.diagnostic.includes(m),m);
};
/**
 * Test receipt scope and every route before returning any new default deployment witnesses.
 *
 * @param name - Public result being admitted.
 * @param r - Local exact-archive repeat.
 * @param origin - Successful producer and independent acceptance of the original route archives.
 * @param prior - Previously verified stream behavior (counter only).
 */
export function witReturnIds(name,r,origin,prior)
{
	assert.ok(name===closure||name===counter);assert.deepEqual([r.schemaVersion,r.candidate],[1,origin.candidate]);
	assert.deepEqual(Object.keys(r.routes).sort(),["ordinary","reviewed"]);
	const fn=name===closure,shape=fn?"closure":"uint64";
	assert.equal(r.scope,fn?"relocated-returned-lean-closure":"relocated-counter-uint64-result");
	assert.equal(r.upload,(fn?meterUpload:exchangeUpload).digest);
	assert.equal(r.baseline,pins[fn?"wit-meters":"wit-delivery"]);
	if(fn)
	{
		assert.equal(r.wasmTools,origin.tools.wasmTools);assert.equal(r.source,"7624a59e8afcb13c7ad611e8839ff04fdd851c5c68d8f94f57b7adc1593e7ca0");
	}
	else
	{
		assert.equal(r.origin,pins["wit-exchange"]);assert.equal(prior.baseline,r.origin);assert.equal(r.fixture,prior.fixtures.stream);
	}
	for(const [route,v] of Object.entries(r.routes))
	{
		const p=fn?origin.routes[route]:origin.client.packages[route],c=v.cases;
		assert.deepEqual([v.archive,v.receipt],[p.archive,p.receipt]);
		if(fn)
		{
			assert.equal(v.ir,route==="ordinary"?"4e07924e087adc6cd8ae80cdc8759cc952a194fd167c76bd1cecc57ea09b7000":"eda8afb87802fbd334660827ebadef9065e48cb9bc651b0663946abbe014cf0e");
			assert.deepEqual(Object.keys(c).sort(),["captured","wrong-argument","wrong-closed","wrong-closure","wrong-value"]);
			assert.deepEqual(c.captured,{guest: "80c54f700019eebb30fab8e5b124574fb2c76085447e7bf7d0785554128db20b",output: String(23n<<32n|19n)});
			rejects(c["wrong-closure"],"c79f1b751e83237d43d43a0b242c29fb4cc5f46e3b4dce1ae23fa1de507f882d","type mismatch in instance export `select-meter`","type mismatch with result type","resource types are not the same");
			rejects(c["wrong-argument"],"fb355f2d995c74d202101922675afe79da2a3a58b6966873619af428dd251f57","type mismatch in instance export `[method]select-meter-function.invoke`","expected primitive `u32` found primitive `bool`");
			rejects(c["wrong-closed"],"26339278e560836edd71abbbdbba0714667c2e7fd494730b6677e1cb54572572","!eq",trap);
			rejects(c["wrong-value"],"203432dc28015567d5c656c17a072f309e54be43118f3b1f0c9b363fbe36596b","!eq",trap);
		}
		else
		{
			assert.equal(v.ir,p.publicIr);assert.deepEqual(Object.keys(c).sort(),["cancel","signed","stream","truncated"]);
			for(const [id,n] of [["stream",8589934593n],["cancel",12884901890n]])
			{
				assert.deepEqual(c[id],{guest: prior.routes[route].results[id].guest,output: String(n)});
				assert.equal(BigInt(prior.routes[route].results[id].observation),n);
			}
			rejects(c.signed,"566b85618dd46a25305022a6d982de5f18ecce5c88757beb7537685f281a4086","type mismatch in instance export `cursor-counts`","type mismatch with result type","expected primitive `s64` found primitive `u64`");
			rejects(c.truncated,"3bfdb603f9175e8ddab1ddc32e3d75c92db0d99eb8d29af25082dc0b0dbba197","client!stats",trap);
		}
	}
	assert.deepEqual(r.routes.reviewed.cases,r.routes.ordinary.cases);
	return ["ordinary-source","reviewed-ir"].map(p=>"wit-wasi/"+shape+"/"+p+"/result");
}

/**
 * Authenticate each original before supplementing existing behavior receipts; never change installed counts.
 *
 * @param name - Frozen local receipt.
 * @param read - Receipt reader from the candidate evidence directory.
 */
export function readWitReturnDeployment(name,read)
{
	const verified=id=>{const raw=read(id);assert.equal(sha256(raw),pins[id]);return JSON.parse(raw);};
	return witReturnIds(name,verified(name),verified(name===closure?"wit-meters":"wit-exchange"),name===counter?verified("wit-delivery"):null);
}
