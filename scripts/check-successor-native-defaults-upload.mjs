/** @file Verify original optional-argument or proof-erasure installations without executing downloaded binaries. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {defaultsUploadSpec,proofSdkUploadSpec,replayDefaultsUpload,verifiedDefaultsPositions} from "./lib/successor-native-defaults-upload.mjs";

const args=process.argv.slice(2),proof=args[0]==="--proof";if(proof)args.shift();
const [out,zip,...extra]=args;assert.ok(out&&!out.startsWith("--")&&!extra.length,"Expected [--proof] RECEIPT [ORIGINAL_ZIP]");
const spec=proof?proofSdkUploadSpec:defaultsUploadSpec,{lane}=spec;
const {a,events,log}=singleSuccessorUpload(lane),repo=fileURLToPath(new URL("..",import.meta.url));
const read=(rev,p)=>execFileSync("git",["-C",repo,"show",rev+":"+p]);
const checked=await withBoundedCandidateArchive(a,zip&&resolve(zip),lane.maxMiB,root=>replayDefaultsUpload(root,events,read,spec));
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const result={scope: spec.scope,hosted,...checked};const ids=verifiedDefaultsPositions(result,spec);
await writeFile(resolve(out),canonicalJson(result),{flag: "wx"});console.log("Verified",ids.length,"C, C++ and Wasmtime positions:",spec.family);
