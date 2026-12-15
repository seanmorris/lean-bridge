/** @file Bind native host builds to the inputs recorded in their receipts. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {writePackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {captureNativeHostReceipt} from "../scripts/lib/native-host-build-receipt.mjs";

for(const host of ["c","cpp"])test(host+" host recorder binds the returned manifest to the installed archive bytes",async t=>{
	const output=await mkdtemp(join(tmpdir(),"host-build-receipt-"));t.after(()=>rm(output,{recursive: true}));
	const file="workshop.tar.gz",bytes=Buffer.from("test SDK "+host),archive=sha256(bytes);
	await writeFile(join(output,file),bytes);
	const profile="native-"+host+"-host-v1",runtimeIdentity=sha256("runtime"),bindingIrSha256=sha256("binding"),name="workshop",version="1.0.0";
	const {packages}=await writePackageSetReceipt({
		root: output
		, component: {id: name+"@"+version,name,version}
		, source: {treeSha256: sha256("tree")}
		, profiles: [{id: profile,bindingIrSha256,runtimeIdentity}]
		, packages: [{
			name,version,profile,target: host,ecosystem: host,role: "component"
			, runtimeIdentity
			, runtimeDelivery: "embedded"
			, requires: []
			, artifacts: [{path: file,sha256: archive}]}]});
	const built={output,targets: [host],bindingIrSha256,packages},receipt=sha256(await readFile(join(output,"package-set-receipt.json")));
	assert.deepEqual(await captureNativeHostReceipt(built,host),{archive,receipt});
	await assert.rejects(captureNativeHostReceipt({...built,packages: [{sha256: archive}]},host));
	await assert.rejects(captureNativeHostReceipt({...built,bindingIrSha256: sha256("other binding")},host));
	const other=host==="c"?"cpp":"c";await assert.rejects(captureNativeHostReceipt({...built,targets: [other]},other));
	await writeFile(join(output,file),Buffer.alloc(bytes.length));await assert.rejects(captureNativeHostReceipt(built,host),{code: "package-set-artifact-mismatch"});
});
