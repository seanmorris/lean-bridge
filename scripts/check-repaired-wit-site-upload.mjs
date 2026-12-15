/** @file Repeat the original stock Wasmtime client installations against exact hosted archives, including after relocation. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {recursiveConsumerImage} from "./lib/repaired-recursive-wit-consumer.mjs";
import {reinstallWitSites,repairedWitSiteLane} from "./lib/repaired-wit-site-consumers.mjs";
import {repairedWitSitePositions,witSiteControl} from "./lib/repaired-wit-sites.mjs";
import {replayWitSpecialUpload,witValueUploads} from "./lib/successor-wit-specializations-replay.mjs";
const args=process.argv.slice(2),control=args[0]==="--control";if(control)args.shift();
const key=args.shift(),spec=witValueUploads["--"+key];assert.ok(spec);const lane=control?spec.lane:repairedWitSiteLane(key,Number(args.shift()),Number(args.shift()));
const [out,zip,...rest]=args;assert.ok(out&&!rest.length);const {a,events,log}=singleSuccessorUpload(lane);
const repo=fileURLToPath(new URL("..",import.meta.url)),read=p=>execFileSync("git",["-C",repo,"show",lane.artifactProduct+":"+p]);
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)},old=await witSiteControl(key);
const result=await withBoundedCandidateArchive(a,zip&&resolve(zip),lane.maxMiB,async root=>{
	const checked=await replayWitSpecialUpload(root,events,lane,spec.suite);if(control)assert.deepEqual({...checked,hosted},old);
	const installs=await reinstallWitSites(key,root,checked.rows,read);
	return {...checked,key,scope: control?"historical-wit-site-installer-control":"repaired-wit-site-installs",image: recursiveConsumerImage,hosted,installs};
});
if(!control)await repairedWitSitePositions(key,result,lane,new Set());
await writeFile(resolve(out),canonicalJson(result),{flag: "wx"});console.log(key,control?"historical installer control":result.positions.length+" repaired positions");
