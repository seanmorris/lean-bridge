/** @file Compare downstream C and C++ executables built from independently reopened Shop and Telemetry packages. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusLibraries} from "../tests/fixtures/type-corpus/cases.mjs";
import {corpusCFamilySource} from "../tests/helpers/type-corpus-c-source.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {oracleLibraries,oracleRoutes} from "./lib/candidate-oracle-handoff.mjs";
import {replayNativeCallbackInstall} from "./lib/repaired-callback-sdk-install.mjs";
import {measureStockNativeCompilers} from "./lib/stock-native-compiler.mjs";

const [library,route,out,...extra]=process.argv.slice(2);
assert.ok(oracleLibraries.includes(library)&&oracleRoutes.includes(route)&&out&&!extra.length);
const read=p=>readFile(new URL("../docs/evidence/"+p,import.meta.url));
const pair=library+"/"+route;
const pinned=async (file,digest)=>{
	const bytes=await read("package-repair-f3376a0/"+file+".json");
	assert.equal(sha256(bytes),digest);
	return JSON.parse(bytes).suites[pair];
};
const before=await pinned("native-oracle-controls","6d9ea8709ea8b85d6da0d6adb71433068c013ce4d4eece837f13d5553e844739");
const {r: after}=await pinned("native-oracles","4bb278ad37cc19a41f40fc592f70ae2c9047203d8e7dec74aa27fdda410533ec");
const original=await read("successor-c601940/"+library+"-"+route+"-hosted.json");
assert.equal(sha256(original),before.parent);
const prior=JSON.parse(original);
assert.equal(before.upload,prior.hosted.upload);
assert.notEqual(before.upload,after.hosted.upload);
const compilers=measureStockNativeCompilers(),image=process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE;
const fixture=corpusLibraries.find(l=>l.id===library),trials={};
const header=await readFile(new URL("../tests/fixtures/type-corpus/consumers/c-family.h",import.meta.url));
for(const [product,record,expected] of [["control",prior,before],["repair",after,after]])
{
	const h=record.hosted,a=JSON.parse(corpusApi("artifacts/"+h.upload));
	assert.deepEqual([record.library,record.route],[library,route]);
	assert.deepEqual([a.id,a.workflow_run.id,a.workflow_run.head_sha,a.expired,a.size_in_bytes,a.digest],[h.upload,h.run,record.verifier,false,h.bytes,h.digest]);
	trials[product]={};
	await withBoundedCandidateArchive(a,null,320,async root=>{
		for(const profile of ["c","cpp"])
		{
			const {row,selected,trial}=expected.reinstalls[profile];
			assert.deepEqual([row,selected],[before.reinstalls[profile].row,before.reinstalls[profile].selected]);
			assert.deepEqual([row.profile,row.path,row.receipt,row.archive.sha256],[profile,route,record.receipt,record.native[profile].archive]);
			const actual=await replayNativeCallbackInstall(library+"/"+profile,row,join(root,"blobs",row.archive.sha256),corpusCFamilySource(fixture,profile),selected,header,undefined,true);
			assert.equal(actual.clientBuildDirectory,"/tmp/callback-sdk-repro/app");
			// Random historical build directories can affect __FILE__. Require every other
			// field and compare both fresh executable digests across the private filesystems.
			assert.deepEqual(actual,{...trial,clientBuildDirectory: actual.clientBuildDirectory,binaries: actual.binaries});
			trials[product][profile]=actual;
			if(product==="repair")assert.deepEqual(actual,trials.control[profile]);
			console.log(pair,product,profile,"checked both link interfaces and all placements",sha256(canonicalJson(actual)));
		}
	});
}
const receipt=canonicalJson({
	scope: "stock-native-oracle-fixed-path",library,route,compilers,image
	, uploads: [before.upload,after.hosted.upload],trials
});
await writeFile(out,receipt,{flag: "wx"});
console.log(pair,"identical independent downstream executables",sha256(receipt));
