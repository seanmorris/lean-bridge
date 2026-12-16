/** @file Authenticate one effect producer and reinstall the exact four original packages in clean stock consumers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {effectUploads,replayEffectUpload} from "./lib/successor-effect-upload.mjs";
import {checkValueTrial} from "./lib/successor-native-values.mjs";
import {nativeEffectBuilds,nativeEffectControl} from "./lib/repaired-native-effect-builds.mjs";
import {repairedNativeEffectOrigin,repairedEffectPositions,nativeEffectImage} from "./lib/repaired-native-effect-installs.mjs";
import {replayNativeCallbackInstall} from "./lib/repaired-callback-sdk-install.mjs";

const args=process.argv.slice(2),control=args[0]==="--control";if(control)args.shift();
const fixed=args[0]==="--private-client-path";if(fixed)args.shift();
const [suite,out,zip,...extra]=args;assert.ok(out&&!extra.length);
const old=await nativeEffectControl(suite),selection=control?effectUploads[suite]:repairedNativeEffectOrigin(suite);
const {spec,lane,scope}=selection;
assert.equal(process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE,nativeEffectImage);
const cwd=fileURLToPath(new URL("..",import.meta.url)),read=p=>execFileSync("git",["show",lane.artifactProduct+":"+p],{cwd});
const {a,log,events}=singleSuccessorUpload(lane);
const result=await withBoundedCandidateArchive(a,zip&&resolve(zip),lane.maxMiB,async root=>{
	const observed=await replayEffectUpload(selection,root,events,read,control?undefined:(captures,rows)=>nativeEffectBuilds(suite,captures,rows,old)),installs=[];
	for(const row of observed.rows)
	{
		const {caller,project}=spec.client(row.profile,read),effectClient={suite,project,stdout: spec.output[row.profile]};
		const route=row.path==="ordinary-source"?"ordinary":"reviewed",archive=join(root,"first",route,row.profile,"handoff",row.archive.path);
		const trial=await replayNativeCallbackInstall(suite,{...row,effectClient},archive,caller,row.selected,null,undefined,fixed);
		checkValueTrial(trial,row,suite,row.selected);spec.checkTrial?.(trial);
		installs.push(trial);
		console.log("Installed and relocated",suite,row.profile,route);
	}
	return {...observed,installs};
});
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const record={...result,suite,scope,hosted,image: nativeEffectImage};
if(control)
{
	const {installs,...observed}=result;
	assert.equal(installs.length,4);assert.deepEqual({...observed,scope,hosted},old);
}
else assert.equal((await repairedEffectPositions(suite,record,new Set())).length,12);
await writeFile(resolve(out),canonicalJson(record),{flag: "wx"});
console.log(control?"Verified historical "+suite+" installations":"Verified twelve repaired "+suite+" effect positions");
