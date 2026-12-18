/** @file Replay the original portable Fin uploads sequentially and bind both to their hosted comparison. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {realpath,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {directFinRoutes} from "./lib/candidate-direct-fin.mjs";
import {portableDirectSpec,repairedPortableDirectSpec,replayPortableDirectRoute} from "./lib/candidate-portable-direct-fin-replay.mjs";
import {directPortableInputs} from "./lib/candidate-direct-fin-portable.mjs";
import {reinstallDirectFinRoute} from "./lib/repaired-portable-direct-fin.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const cwd=repair?await realpath(args.shift()):null;
const [run,job,out,...zips]=args;assert.ok(/^\d+$/u.test(run)&&/^\d+$/u.test(job)&&out&&[0,2].includes(zips.length),"Expected [--repair <product checkout>] <run> <job> <new receipt> [ordinary ZIP reviewed ZIP]");
if(repair)await directPortableInputs(cwd,true);
const spec=repair?repairedPortableDirectSpec:portableDirectSpec;
const origin=fetchCandidateTrialOrigin(spec,{run: Number(run),job: Number(job)}),routes={},groups={},uploads={};
for(const [i,route] of directFinRoutes.entries())
{
	const a=origin.uploads[route];const result=await withBoundedCandidateArchive(a,zips[i],spec.uploads[route][1],async root=>{
		const got=await replayPortableDirectRoute(root,route,origin,(rev,p)=>execFileSync("git",["show",rev+":"+p]),repair);
		if(repair)got.reinstalled=await reinstallDirectFinRoute(cwd,root,got,true);return got;
	});
	routes[route]=result;groups[route]=sha256(canonicalJson(result.group));uploads[route]={id: a.id,bytes: a.size_in_bytes,zip: a.digest};
	console.log(route+" original handoffs replayed: "+groups[route]);
}
assert.equal(sha256(canonicalJson(groups)),origin.comparison);
const proof={schemaVersion: 1,scope: repair?"reinstalled-repaired-portable-direct-fin":"replayed-portable-direct-fin",routes,comparison: origin.comparison,log: origin.log,hosted: {...origin.hosted,uploads}};
const bytes=canonicalJson(proof);await writeFile(out,bytes,{flag: "wx"});console.log("Verified both original portable Fin uploads: "+sha256(bytes));
