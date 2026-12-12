/** @file Accept dependent or specialized signatures only after replay of their own original digest-verified hosted upload. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {liveSdkLane,replayLiveSdks,verifiedLiveSdkPositions} from "./lib/successor-dependent-sdk-replay.mjs";
import {witSpecialLane,replayWitSpecialUpload,verifiedWitSpecialPositions} from "./lib/successor-wit-specializations-replay.mjs";

const args=process.argv.slice(2),special=args[0]==="--specialized-wit";if(special)args.shift();
const [out,zip,...extra]=args;assert.ok(out&&!out.startsWith("--")&&!extra.length,"Expected [--specialized-wit] RECEIPT [ORIGINAL_ZIP]");
const lane=special?witSpecialLane:liveSdkLane;
const {a,events,log}=singleSuccessorUpload(lane),repo=fileURLToPath(new URL("..",import.meta.url));
const read=(rev,p)=>execFileSync("git",["-C",repo,"show",rev+":"+p]);
const checked=await withBoundedCandidateArchive(a,zip&&resolve(zip),lane.maxMiB,root=>special?replayWitSpecialUpload(root,events,lane):replayLiveSdks(root,events,lane.verifier,read));
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const result={scope: "successor-installed-dependent-sdks",hosted,...checked};const ids=special?verifiedWitSpecialPositions(result):verifiedLiveSdkPositions(result);
await writeFile(resolve(out),canonicalJson(result),{flag: "wx"});console.log("Verified",ids.length,"installed signatures:",lane.only);
