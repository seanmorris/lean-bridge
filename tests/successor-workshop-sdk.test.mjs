/** @file Exercise independent Workshop ownership contracts and reject conflicting co-installed SDK files. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {existsSync} from "node:fs";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {workshopReview} from "../scripts/lib/successor-workshop-contract.mjs";
import {publicWorkshopFiles} from "../scripts/lib/successor-workshop-move.mjs";
import {callbackBytes,observeSdkClient} from "../scripts/lib/candidate-callback-sdk-move.mjs";
import {workshopPositions} from "../scripts/lib/successor-workshop-evidence.mjs";
import {verifiedWorkshopPositions} from "../scripts/lib/successor-workshop-upload.mjs";

for(const [host,fixture,count] of [["c","c-host-members",7],["cpp","cpp-host-workshop",12]])
{
	test("Workshop "+host+" review distinguishes a returned choice, thrown owner and original host failure",async()=>{
		const imports=JSON.parse(await readFile(new URL("./fixtures/"+fixture+"/lean-bridge.hosts.json",import.meta.url)));
		const review=workshopReview(host,imports),get=n=>review.declarations.find(d=>d.name===n);
		assert.equal(review.declarations.length,count);
		assert.deepEqual(get("choose").failure.errors,[]);assert.equal(get("choose").result.ownership,"lease");
		assert.deepEqual(get("fail_with").failure.errors,["error:EIO.Workshop.failWith"]);assert.deepEqual(get("fail_with").source.extensions["lean-bridge.dev/error-payload-site"],get("identity").result);
		assert.equal(get("read").failure.errors.length,2);
		const peer=workshopReview(host,imports,"peer");assert.deepEqual(review.types,peer.types);assert.notEqual(hashBindingIr(review),hashBindingIr(peer));
		imports.types[0].host.identity="strong-canonical";assert.throws(()=>workshopReview(host,imports));
	});
}
test("a shared prefix preserves unique files and refuses differing common SDK bytes",()=>{
	const sdk=(name,id)=>({manifest: {name,files: {["include/"+name+".h"]: id,"lib/runtime.so": id,"share/lean-bridge/binding-ir.json": {bytes: 3,sha256: name}}}});
	const id={bytes: 10,sha256: "a".repeat(64)},one=sdk("workshop",id),two=sdk("peer",{...id});
	assert.deepEqual([...publicWorkshopFiles([one,two]).keys()].sort(),["include/peer.h","include/workshop.h","lib/runtime.so"]);
	two.manifest.files["lib/runtime.so"]={...id,sha256: "b".repeat(64)};assert.throws(()=>publicWorkshopFiles([one,two]),/Incompatible shared SDK file/u);
});

test("hosted Workshop credit requires both products in the moved process and both ELF link orders",async()=>{
	const read=async name=>JSON.parse(await readFile(new URL("../docs/evidence/successor-c601940/workshop-"+name+"-hosted.json",import.meta.url)));
	const {build}=await read("build"),receipt=await read("moves");
	assert.equal((await verifiedWorkshopPositions(receipt)).length,8);
	for(const change of [
		p=>p.trial.reoccupied.pkg.initialized.pop()
		, p=>p.trial.relocated.config.componentOrder.reverse()
		, p=>{p.peer=p.row.receipt;}
	]) {
		const data=structuredClone(receipt.data);change(data.pairs[0]);assert.throws(()=>workshopPositions(build,data));
	}
});

test("the live observer checks the two actual ELF providers and their requested link order",{skip: process.arch!=="x64"||!["/usr/bin/cc","/usr/bin/readelf","/lib64/ld-linux-x86-64.so.2"].every(existsSync)},async t=>{
	const root=await mkdtemp(join(tmpdir(),"sdk-observer-test-"));t.after(()=>rm(root,{recursive: true}));
	const sdk=join(root,"sdk with spaces"),lib=join(sdk,"lib"),bin=join(sdk,"bin/client");
	await mkdir(lib,{recursive: true});await mkdir(join(sdk,"bin"));await mkdir(join(root,"unrelated"));
	const names=["liblb_workshop.so","liblb_peer.so"],manifest={files: {}};
	for(const [i,name] of names.entries())
	{
		const source=join(root,"provider"+i+".c");await writeFile(source,"int provider"+i+"(void) { return "+i+"; }\n");
		execFileSync("/usr/bin/cc",["-shared","-fPIC","-Wl,-soname,"+name,source,"-o",join(lib,name)]);
		manifest.files["lib/"+name]={sha256: callbackBytes(await readFile(join(lib,name)))};
	}
	const main=join(root,"client.c");
	await writeFile(main,`#include <stdio.h>
#include <stdlib.h>
int provider0(void); int provider1(void);
static void shutdown_probe(void) {
    if (getenv("LD_DEBUG")) fputs("late client diagnostic\\n", stderr);
}
int main(void) {
#ifdef CHECK_SHUTDOWN
    if (atexit(shutdown_probe)) return 2;
#endif
    return provider0()+provider1()!=1;
}
`);
	const row={stdout: callbackBytes(""),libraries: names,checks: 1};
	for(const order of [names,names.toReversed()])
	{
		const build=[main,"-L"+lib,...order.map(n=>"-l:"+n),"-Wl,-rpath,$ORIGIN/../lib","-o",bin];
		execFileSync("/usr/bin/cc",build);
		const call=expectedNeeded=>observeSdkClient(bin,sdk,root,row,manifest,{traceInitializers: true,expectedNeeded});
		const observed=await call(order);assert.deepEqual(observed.initialized,names.map(n=>"sdk with spaces/lib/"+n).sort());
		await assert.rejects(call(order.toReversed()),/requested component order/u);
		execFileSync("/usr/bin/cc",["-DCHECK_SHUTDOWN",...build]);
		await assert.rejects(call(order),/late client diagnostic/u);
	}
});
