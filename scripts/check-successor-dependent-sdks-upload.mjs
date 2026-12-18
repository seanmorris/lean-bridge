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
import {witValueUploads,replayWitSpecialUpload,verifiedWitSpecialPositions} from "./lib/successor-wit-specializations-replay.mjs";

const args=process.argv.slice(2),wit=Object.hasOwn(witValueUploads,args[0])?witValueUploads[args.shift()]:null;
const [out,zip,...extra]=args;assert.ok(out&&!out.startsWith("--")&&!extra.length,"Expected ["+Object.keys(witValueUploads).join(" | ")+"] RECEIPT [ORIGINAL_ZIP]");
const lane=wit?.lane??liveSdkLane;
const {a,events,log}=singleSuccessorUpload(lane),repo=fileURLToPath(new URL("..",import.meta.url));
const read=(rev,p)=>execFileSync("git",["-C",repo,"show",rev+":"+p]);
const checked=await withBoundedCandidateArchive(a,zip&&resolve(zip),lane.maxMiB,root=>wit?replayWitSpecialUpload(root,events,lane,wit.suite):replayLiveSdks(root,events,lane.verifier,read));
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const result={scope: "successor-installed-dependent-sdks",hosted,...checked};const ids=wit?verifiedWitSpecialPositions(result,lane,wit.suite):verifiedLiveSdkPositions(result);
await writeFile(resolve(out),canonicalJson(result),{flag: "wx"});
console.log("Verified",ids.length,lane.only==="fixed-fin-wit"?"deployment positions:":"installed positions:",lane.only);
