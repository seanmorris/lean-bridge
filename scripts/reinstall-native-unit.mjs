/** @file Use the uploaded C/C++ SDKs, not a local Lean build or a caller from a different release. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256,canonicalJson} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {unitArchive,unitContract,unitInputs,unitPasses,unitRoutes} from "./lib/successor-native-unit.mjs";
import {replayNativeCallbackInstall} from "./lib/repaired-callback-sdk-install.mjs";
import {nativeUnitParents,nativeUnitImage,checkNativeUnitConsumer,checkNativeUnitTrials} from "./lib/repaired-native-unit-installs.mjs";
const args=process.argv.slice(2),control=args[0]==="--control";if(control)args.shift();
const fixed=args[0]==="--private-client-path";if(fixed)args.shift();
const [host,out,...extra]=args;assert.ok(out&&!extra.length);const parents=await nativeUnitParents(host),{caller}=parents;
const {parent: current,pin}=control?await unitInputs(host):{parent: parents.current,pin: parents.pin};
assert.equal(process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE,nativeUnitImage);
const command="/usr/bin/"+(host==="c"?"cc":"c++");
const [version,digest]=execFileSync("docker",[
	"run"
	, "--rm"
	, "--pull=never"
	, "--network=none"
	, "--read-only"
	, "--cpus=1"
	, "--memory=128m"
	, "--entrypoint"
	, "/bin/sh"
	, nativeUnitImage

	, "-ec"
	, '"$1" -dumpfullversion; sha256sum "$1"'
	, "_"
	, command],{encoding: "utf8",timeout: 30000}).trimEnd().split("\n");
const compiler={command,version,sha256: digest.split("  ")[0]};assert.deepEqual(compiler,parents.control.compilers[host]);
const h=current.hosted,rows=[];
await withBoundedCandidateArchive({id: h.upload,size_in_bytes: h.bytes,digest: h.digest},null,230,async root=>{
	for(const route of unitRoutes)
	{
		const trials={};let row;
		for(const pass of unitPasses)
		{
			const {row: actual}=await unitArchive(root,host,pass,route,current.routes[route]);if(row)assert.deepEqual(actual,row);else row=actual;
			trials[pass]=await replayNativeCallbackInstall("unit",{...row,unitCallback: true},join(root,"first",route,"handoff",row.archive.path),caller,row.selected,null,undefined,fixed);
			console.log("Installed and relocated",host,route,pass);
		}
		rows.push({route,row,contract: unitContract,trials});
	}
});
const result={scope: control?"historical-native-unit-installs":"installed-repaired-native-unit",product: current.product,parent: pin,compiler,image: nativeUnitImage,hosted: h,rows};
if(control)
{
	assert.deepEqual(current.routes,parents.current.routes);
	checkNativeUnitTrials(host,parents,rows);
}
else checkNativeUnitConsumer(host,parents,result,new Set());
const b=canonicalJson(result);await writeFile(out,b,{flag: "wx"});console.log(host,sha256(b));
