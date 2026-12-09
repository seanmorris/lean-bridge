/** @file Replay the original managed Fin uploads sequentially and bind both to their hosted comparison. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {directFinRoutes} from "./lib/candidate-direct-fin.mjs";
import {managedDirectSpec,replayManagedDirectRoute} from "./lib/candidate-managed-direct-fin-replay.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";

const [run,job,out,...zips]=process.argv.slice(2);assert.ok(/^\d+$/u.test(run)&&/^\d+$/u.test(job)&&out&&[0,2].includes(zips.length),"Expected <run> <job> <new receipt> [ordinary ZIP reviewed ZIP]");
const origin=fetchCandidateTrialOrigin(managedDirectSpec,{run: Number(run),job: Number(job)}),routes={},groups={},uploads={};
for(const [i,route] of directFinRoutes.entries())
{
	const a=origin.uploads[route];const result=await withBoundedCandidateArchive(a,zips[i],256,root=>replayManagedDirectRoute(root,route,origin,(rev,p)=>execFileSync("git",["show",rev+":"+p])));
	routes[route]=result;groups[route]=sha256(canonicalJson(result.group));uploads[route]={id: a.id,bytes: a.size_in_bytes,zip: a.digest};
	console.log(route+" original handoffs replayed: "+groups[route]);
}
assert.equal(sha256(canonicalJson(groups)),origin.comparison);
const proof={schemaVersion: 1,scope: "replayed-managed-direct-fin",routes,comparison: origin.comparison,log: origin.log,hosted: {...origin.hosted,uploads}};
const bytes=canonicalJson(proof);await writeFile(out,bytes,{flag: "wx"});console.log("Verified both original managed Fin uploads: "+sha256(bytes));
