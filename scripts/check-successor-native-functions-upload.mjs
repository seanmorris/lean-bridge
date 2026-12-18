/** @file Independently replay the two-route native application releases without executing uploaded binaries. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {nativeFunctionsLane,repairedNativeFunctionsLane,replayNativeFunctions,verifiedNativeFunctionPositions} from "./lib/successor-native-functions-upload.mjs";
import {reinstallNativeFunctionClients} from "./lib/repaired-native-function-installs.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const lane=repair?repairedNativeFunctionsLane(Number(args.shift()),Number(args.shift())):nativeFunctionsLane;
const fixed=repair&&args[0]==="--private-client-path";if(fixed)args.shift();
const [out,zip,...extra]=args;assert.ok(out&&!extra.length,"Expected [--repair RUN JOB] a new receipt path and optionally the original ZIP");
const {a,events,log}=singleSuccessorUpload(lane),repo=fileURLToPath(new URL("..",import.meta.url));
const read=(rev,p)=>execFileSync("git",["-C",repo,"show",rev+":"+p]);
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const result=await withBoundedCandidateArchive(a,zip&&resolve(zip),lane.maxMiB,async root=>{
	const checked=await replayNativeFunctions(root,events,read,lane),r={scope: (repair?"repaired":"successor")+"-installed-native-functions",hosted,...checked};
	verifiedNativeFunctionPositions(r,repair);
	if(repair)r.independent=await reinstallNativeFunctionClients(r,root,p=>read(r.product,p),fixed);return r;
});
await writeFile(resolve(out),canonicalJson(result),{flag: "wx"});console.log("Verified 30 installed application-function and Ticket callback positions");
