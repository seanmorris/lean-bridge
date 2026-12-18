/** @file Produce a compact receipt only after both authenticated original uploads match the producer's comparison. */
import assert from "node:assert/strict";
import {realpath,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./candidate-bounded-archive.mjs";
import {directFinRoutes} from "./candidate-direct-fin.mjs";
/**
 * Replay the installed signatures for the selected downstream profile.
 *
 * @param args - Command-line arguments for the replay.
 * @param lane - Target-specific installation and verification settings.
 */
export async function replayInstalledSignatures(args,lane)
{
	const [checkout,id,out,...zips]=args;
	assert.ok(checkout&&Object.hasOwn(lane.pins,id)&&out&&[0,2].includes(zips.length),"Expected CHECKOUT SUITE NEW_RECEIPT [ORDINARY_ZIP REVIEWED_ZIP]");
	const origin=lane.origin(id),{verifier}=lane.producer(id),inputs=await lane.inputs(await realpath(checkout),id);
	const routes={},groups={},uploads={},hash=x=>sha256(canonicalJson(x));
	for(const [i,route] of directFinRoutes.entries())
	{
		const a=origin.uploads[route],{group,records}=await withBoundedCandidateArchive(a,zips[i],lane.maxMiB,root=>lane.replay(root,id,route,verifier,origin,inputs));
		routes[route]={group,packages: records.first.packages,trials: {first: records.first.trial,second: records.second.trial}};
		groups[route]=hash(group);uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
		console.log("Verified both "+id+" "+route+" "+lane.label+" handoffs and installed callers.");
	}
	assert.equal(hash(groups),origin.comparison[id]);assert.notEqual(routes["ordinary-source"].trials.first.release.receipt,routes["reviewed-ir"].trials.first.release.receipt);
	const compact={schemaVersion: 1,scope: lane.scope,suite: id,candidate: corpusCandidate,verifier,routes,hosted: {...origin.hosted,uploads},comparison: origin.comparison[id],log: origin.log};
	lane.checkCompact?.(compact,id);
	await writeFile(out,canonicalJson(compact),{flag: "wx"});console.log("Verified "+id+" "+lane.label+" receipt: "+hash(compact));
}
