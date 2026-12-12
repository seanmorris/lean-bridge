/** @file Verify complete original nested record releases and both physically moved C/C++ clients. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {nestedProduct} from "./lib/successor-native-nested.mjs";
import {replayNestedSdk,stockSdkReplaySpec,verifiedNestedSdkPositions} from "./lib/successor-native-nested-upload.mjs";
import {effectUploads,replayEffectUpload,verifiedEffectPositions} from "./lib/successor-effect-upload.mjs";
import {unitLane,unitScope,replayUnitUpload,verifiedUnitPositions} from "./lib/successor-native-unit-upload.mjs";

const args=process.argv.slice(2),suite=args[0]?.startsWith("--")?args.shift().slice(2):"nested-records";
const [out,zip,...extra]=args;assert.ok(out&&!extra.length,"Expected [--suite-name] new-receipt-path [original.zip]");
const effect=Object.hasOwn(effectUploads,suite)?effectUploads[suite]:null,unit=suite==="unit";
const {lane,scope}=unit?{lane: unitLane,scope: unitScope}:effect??stockSdkReplaySpec(suite);
const {a,events,log}=singleSuccessorUpload(lane),repo=fileURLToPath(new URL("..",import.meta.url)),read=p=>execFileSync("git",["-C",repo,"show",nestedProduct+":"+p]);
const checked=await withBoundedCandidateArchive(a,zip&&resolve(zip),lane.maxMiB,root=>unit?replayUnitUpload(root,events):effect?replayEffectUpload(effect,root,events,read):replayNestedSdk(root,events,read,suite));
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const result={scope,hosted,...checked},ids=unit?await verifiedUnitPositions(result):effect?verifiedEffectPositions(effect,result):await verifiedNestedSdkPositions(result,suite);
await writeFile(resolve(out),canonicalJson(result),{flag: "wx"});console.log("Verified",ids.length,suite,"C and C++",scope.startsWith("successor-installed-")?"installed positions":"deployment positions");
