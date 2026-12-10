/** @file Credit only the three effect signatures exercised by the relocated Workshop clients. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {exchangeUpload} from "./candidate-wit-exchange-origin.mjs";

export const immediateRevision="872333ad559db9e76a55defc183eb7ad783dd319";
const evidence="wit-immediate",baseline="f945019e9fb594a293797f124f4927aa5e056bbcae67d535bb2b02497ce33b04";
const pin={sha256: "10dee034d54ef67f01b4bd3eee3adda986bfc3052dd1a5e41691d5a0ce27dbdd",voComment: 6412};
const expected={
	original: "03368f6ce791d37add81010bff37b6fdaa83dd7ef51e5c4eac405e52323617f1"
	, "wrong-import": "88d99cbb3bc7376f918bacc9d11e8b61ecfb4037bc99a6258be81931bbee42a2"
	, "wrong-io-message": "c197920155e22c962d441bc6e0c3741ab03402d221d28a4a5e10acfdc8f29f2f"
	, "wrong-message": "4867fb14a717640931689401fbb2f2778c2e800941c84852e60b67fb83bb67c9"
	, "provider-trap": "233978384fb11141f5e9ec03bd48bb23ec2b010cc52e65907550c15db5f3d1d1"
};
/**
 * Require executable failures at the right layer as well as the successful recovery.
 *
 * @param r - Installed client report.
 * @param hosted - Pinned original hosted archive provenance and prior independent reproduction.
 */
export function immediateKeys(r,hosted)
{
	assert.equal(sha256(canonicalJson(hosted)),baseline);
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.baseline,r.upload],[1,"installed-wit-immediate-effects",corpusCandidate,baseline,exchangeUpload.digest]);
	assert.deepEqual([hosted.origin.upload,hosted.origin.digest],[exchangeUpload.id,r.upload]);
	assert.deepEqual(Object.keys(r.routes).sort(),["ordinary","reviewed"]);
	for(const [route,v] of Object.entries(r.routes))
	{
		const p=hosted.client.packages[route];assert.deepEqual([v.archive,v.receipt,v.ir],[p.archive,p.receipt,p.publicIr]);
		const t=v.results;assert.deepEqual(Object.keys(t).sort(),Object.keys(expected).sort());
		assert.deepEqual(t.original,{guest: expected.original,observation: 4294967295});
		for(const [id,digest] of Object.entries(expected))
		{
			if(id==="original")continue;
			const f=t[id];assert.equal(f.exit,1);assert.equal(id==="provider-trap"?f.owner:f.guest,digest);
			if(id==="wrong-import")
			{
				assert.match(f.diagnostic,/type mismatch in instance export `mapped`/u);
				assert.match(f.diagnostic,/expected primitive `u64` found primitive `string`/u);
				continue;
			}
			assert.match(f.diagnostic,/wasm trap: wasm `unreachable` instruction executed/u);
			if(id==="provider-trap")assert.match(f.diagnostic,/0:\s*0x[0-9a-f]+ - <unknown>!read\n/u);
			else assert.match(f.diagnostic,/code!eq\n[^\n]*code!string/u);
		}
	}
	assert.deepEqual(r.routes.ordinary.results,r.routes.reviewed.results);
	return ["ordinary-source","reviewed-ir"].flatMap(path=>["io","eio","declared-error"].map(s=>"wit-wasi/"+s+"/"+path+"/signature"));
}

/**
 * Join the authenticated behavioral and default-launch witnesses without replacing an earlier result.
 *
 * @param exact - Map keyed by matrix position.
 * @param ledger - Frozen candidate's evidence ledger.
 * @param read - Return local receipt bytes by basename.
 */
export function addWitImmediateCells(exact,ledger,read)
{
	if(!ledger.witImmediateEffects)return 0;
	assert.equal(ledger.candidate,corpusCandidate);assert.deepEqual(ledger.witImmediateEffects,pin);
	assert.equal(ledger.witObjectExchange.sha256,baseline);
	const raw=read(evidence);assert.equal(sha256(raw),pin.sha256);
	const keys=immediateKeys(JSON.parse(raw),JSON.parse(read("wit-exchange")));
	for(const key of keys)assert.ok(!exact.has(key),key);
	for(const key of keys)exact.set(key,{evidence,voComment: pin.voComment});
	return keys.length;
}
