/** @file Authenticate and replay two original direct Fin uploads without keeping both expanded. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./candidate-bounded-archive.mjs";
import {directFinRoutes} from "./candidate-direct-fin.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";

/**
 * Inspect the uploaded Fin archives for the selected consumer.
 *
 * @param options - Selected upload lane, inspection callback and archive limits.
 * @param options.args - Arguments for the selected operation.
 * @param options.host - Downstream runtime or language.
 * @param options.spec - Producer settings for this suite.
 * @param options.inspect - Inspect the recorded producer output.
 * @param options.maxMiB - Maximum upload size in MiB.
 */
export async function replayFinUploads({args,host,spec,inspect,maxMiB})
{
	const [run,job,out,...zips]=args;assert.ok(/^\d+$/u.test(run)&&/^\d+$/u.test(job)&&out&&[0,2].includes(zips.length),"Expected <run> <job> <new receipt> [ordinary ZIP reviewed ZIP]");
	const origin=fetchCandidateTrialOrigin(spec,{run: Number(run),job: Number(job)}),routes={},groups={},uploads={};
	for(const [i,route] of directFinRoutes.entries())
	{
		const a=origin.uploads[route];const result=await withBoundedCandidateArchive(a,zips[i],maxMiB,root=>inspect(root,route,origin,(rev,p)=>execFileSync("git",["show",rev+":"+p])));
		routes[route]=result;groups[route]=sha256(canonicalJson(result.group));uploads[route]={id: a.id,bytes: a.size_in_bytes,zip: a.digest};
		console.log(route+" original handoffs replayed: "+groups[route]);
	}
	assert.equal(sha256(canonicalJson(groups)),origin.comparison);
	const proof={schemaVersion: 1,scope: "replayed-"+host+"-direct-fin",routes,comparison: origin.comparison,log: origin.log,hosted: {...origin.hosted,uploads}};
	const bytes=canonicalJson(proof);await writeFile(out,bytes,{flag: "wx"});console.log( "Verified both original "+host+" Fin uploads: "+sha256(bytes));
}
