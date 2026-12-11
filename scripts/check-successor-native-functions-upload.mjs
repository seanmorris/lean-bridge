/** @file Independently replay the two-route native application releases without executing uploaded binaries. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {nativeFunctionsLane as lane,replayNativeFunctions,verifiedNativeFunctionPositions} from "./lib/successor-native-functions-upload.mjs";

const [out,zip,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length,"Expected a new receipt path and optionally the original ZIP");
const {a,events,log}=singleSuccessorUpload(lane),repo=fileURLToPath(new URL("..",import.meta.url));
const read=(rev,p)=>execFileSync("git",["-C",repo,"show",rev+":"+p]);
const checked=await withBoundedCandidateArchive(a,zip&&resolve(zip),lane.maxMiB,root=>replayNativeFunctions(root,events,read));
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const result={scope: "successor-installed-native-functions",hosted,...checked};verifiedNativeFunctionPositions(result);
await writeFile(resolve(out),canonicalJson(result),{flag: "wx"});console.log("Verified 30 installed application-function and Ticket callback positions");
