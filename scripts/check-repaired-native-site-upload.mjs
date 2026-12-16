/** @file Independently download, validate, install and relocate both C and C++ archives from both author routes. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {nativeSiteControl} from "./lib/repaired-native-site-builds.mjs";
import {repairedSiteOrigin,repairedSitePositions} from "./lib/repaired-native-site-installs.mjs";
import {stockSdkReplaySpec,replayNestedSdk,verifiedNestedSdkPositions} from "./lib/successor-native-nested-upload.mjs";
import {replayNativeCallbackInstall} from "./lib/repaired-callback-sdk-install.mjs";
import {nativeUnitImage} from "./lib/repaired-native-unit-installs.mjs";
const args=process.argv.slice(2),historical=args[0]==="--control";if(historical)args.shift();
const fixed=args[0]==="--private-client-path";
if(fixed)args.shift();
const suite=args.shift(),spec=stockSdkReplaySpec(suite);
const lane=historical?spec.lane:repairedSiteOrigin(suite,Number(args.shift()),Number(args.shift()));
const [out,zip,...extra]=args;assert.ok(out&&!extra.length);
const image=process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE;assert.match(image,/^sha256:[0-9a-f]{64}$/u);
const {a,events,log}=singleSuccessorUpload(lane),repo=fileURLToPath(new URL("..",import.meta.url)),product=lane.artifactProduct;
const read=p=>execFileSync("git",["-C",repo,"show",product+":"+p]);
if(fixed)assert.equal(image,nativeUnitImage);
const install=async(name,row,archive,caller,selected)=>{
	const trial=await replayNativeCallbackInstall(name,row,archive,caller,selected,null,undefined,fixed);
	if(fixed)assert.equal(trial.clientBuildDirectory,"/tmp/callback-sdk-repro/app");
	return trial;
};
const {installs,...observed}=await withBoundedCandidateArchive(a,zip&&resolve(zip),lane.maxMiB,root=>replayNestedSdk(root,events,read,suite,{product,verifier: lane.verifier,install}));
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const r={...observed,hosted,scope: historical?spec.scope:"repaired-stock-native-sites"};
if(historical)
{await verifiedNestedSdkPositions(r,suite);assert.deepEqual(r,await nativeSiteControl(suite));}
const result={...r,suite,image,installs,...historical?{scope: "historical-native-site-installer-control"}:{}};
if(!historical)await repairedSitePositions(result,suite,lane);
await writeFile(resolve(out),canonicalJson(result),{flag: "wx"});console.log("Installed four",suite,"SDKs before and after relocation;",historical?"historical control only":r.positions.length+" repaired positions");
