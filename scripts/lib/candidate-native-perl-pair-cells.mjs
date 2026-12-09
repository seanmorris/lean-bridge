/** @file Require both authenticated candidate replays before granting exact C, C++ or Perl positions. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {nativePerlBuildPair} from "./candidate-native-perl-build-pair.mjs";

const common=["resource/parameter","resource/result","resource/field","checked-record/callback-parameter","checked-record/callback-result","proof/callback-parameter","proof/callback-result"];
const extraPerl=["checked-record/parameter","checked-record/result","checked-record/field","subtype/field","proof/field"];
/**
 * Only direct observed positions: a ticket inside a callback's Claim is not a callback taking a ticket.
 * The C/C++ direct record, proof-field and subtype-field positions already have distinct receipts.
 *
 * @param profile - Selected producer lane.
 */
export function nativePerlNewPositions(profile)
{
	assert.ok(["native","perl"].includes(profile));
	const hosts=profile==="perl"?["perl"]:["c","cpp"],edges=profile==="perl"?[...common,...extraPerl]:common;
	return hosts.flatMap(h=>["ordinary-source","reviewed-ir"].flatMap(path=>edges.map(edge=>{
		const [shape,pos]=edge.split("/");return [h,shape,path,pos].join("/");
	})));
}
/**
 * Replay the entire comparison before adding any cells. A single successful build is insufficient.
 *
 * @param exact - Qualified inventory positions.
 * @param ledger - Current candidate's pinned evidence ledger.
 * @param read - Reader for canonical evidence JSON by file stem.
 */
export function addNativePerlPairCells(exact,ledger,read)
{
	const entries=ledger.ownedNativePerlPairs;if(!entries)return 0;
	assert.equal(ledger.candidate,corpusCandidate);
	const additions=new Map(),pinned=(name,pin)=>{
		const bytes=read(name);assert.match(pin,/^[0-9a-f]{64}$/u);assert.equal(sha256(bytes),pin,name);
		const v=JSON.parse(bytes);assert.equal(canonicalJson(v),bytes.toString());return v;
	};
	for(const [profile,entry] of Object.entries(entries))
	{
		const keys=nativePerlNewPositions(profile),name="owned-"+profile+"-pair";
		assert.ok(Number.isSafeInteger(entry.voComment)&&entry.voComment>0);assert.equal(entry.builds.length,2);
		const trials=entry.builds.map((pin,i)=>{
			const prefix=name+(i===0?"-first":"-second"),acceptance=pinned(prefix,pin.acceptance),replay=pinned(prefix+"-sites",pin.sites);
			assert.deepEqual([acceptance.hosted.runId,acceptance.hosted.job.id,acceptance.hosted.artifact.id],[pin.run,pin.job,pin.upload]);
			return {acceptance,replay};
		});
		assert.deepEqual(nativePerlBuildPair(profile,ledger.candidate,trials),pinned(name,entry.comparison));
		for(const key of keys)
		{
			assert.ok(!exact.has(key)&&!additions.has(key),key);
			additions.set(key,{evidence: name,voComment: entry.voComment});
		}
	}
	for(const [k,v] of additions)exact.set(k,v);
	return additions.size;
}
