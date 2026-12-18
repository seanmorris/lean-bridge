/** @file Verify the original hosted ownership SDK and install each exact archive into an independent consumer. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {replayNativeCallbackInstall} from "./lib/repaired-callback-sdk-install.mjs";
import {checkOwnedWitInstalls} from "./lib/repaired-owned-wit-installs.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {checkValueTrial} from "./lib/successor-native-values.mjs";
import {inspectOwnedWit,witOwnedReference} from "./lib/successor-wit-owned.mjs";
import {ownedWitLane,ownedWitOrigin,repairedOwnedWitOrigin,replayOwnedWitUpload,verifiedOwnedWitPositions} from "./lib/successor-owned-wit-upload.mjs";
const args=process.argv.slice(2),fixed=args[0]==="--private-client-path";if(fixed)args.shift();
const [mode,out,saved,...extra]=args,repair=mode==="--repair";
assert.ok((repair||mode==="--controls")&&out&&!extra.length);
const lane={...ownedWitLane,...repair?repairedOwnedWitOrigin:ownedWitOrigin};
const {a,events,log}=singleSuccessorUpload(lane),image=process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE;
assert.match(image,/^sha256:[a-f0-9]{64}$/u);
const read=p=>execFileSync("git",["show",lane.artifactProduct+":"+p]);
const data=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
	const observation=await replayOwnedWitUpload(root,events,lane.verifier,read,repair);
	const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
	const build={scope: (repair?"repaired":"successor")+"-stock-owned-wit",hosted,...observation};
	if(!repair)
{
		const prior=await readFile(new URL("../docs/evidence/successor-c601940/wit-ownership-hosted.json",import.meta.url));
		assert.equal(sha256(prior),"543e0415612a16d82b87703277885ca29198b99cd8393b98be1ef90625cc59f0");assert.equal(prior.toString(),canonicalJson(build));
		await verifiedOwnedWitPositions(build);
}
	const installs=[];
	for(const [i,ref] of (await witOwnedReference()).entries())
{
		const folder=join(root,"first",ref.route),{row,caller,providers}=await inspectOwnedWit(folder,ref,read);
		assert.deepEqual(row,build.rows[i]);assert.deepEqual(providers,build.libraries[ref.route]);
		console.log("Stock Wasmtime install: "+ref.route);
		const trial=await replayNativeCallbackInstall("owned-wit",{...row,ownership: ref.route.endsWith("-full")?"full":"result-only"},join(folder,"handoff",row.archive.path),caller,providers,null,undefined,fixed);
		checkValueTrial(trial,row,"owned-wit",providers);
		installs.push({route: ref.route,receipt: row.receipt,archive: row.archive.sha256,trial});
}
	return {build,installs,image};
});
await checkOwnedWitInstalls(data,repair);await writeFile(out,canonicalJson(data),{flag: "wx"});console.log("Verified four independent Wasmtime installations: "+sha256(canonicalJson(data)));
