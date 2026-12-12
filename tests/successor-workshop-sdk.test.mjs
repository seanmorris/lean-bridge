/** @file Exercise independent Workshop ownership contracts and reject conflicting co-installed SDK files. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {workshopReview} from "../scripts/lib/successor-workshop-contract.mjs";
import {publicWorkshopFiles} from "../scripts/lib/successor-workshop-move.mjs";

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
