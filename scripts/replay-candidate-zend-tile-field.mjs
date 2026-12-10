/** @file Rebuild the two field witnesses from the authenticated uploads, without running a new producer. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {directFinRoutes} from "./lib/candidate-direct-fin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {zendCallbackInputs} from "./lib/candidate-zend-refined-callbacks.mjs";
import {checkZendCallbackRun} from "./lib/candidate-zend-callback-clients.mjs";
import {checkFreshCallbackRecord} from "./lib/candidate-zend-callback-receipt.mjs";
import {checkZendTileFieldModel,checkZendTileExecutions,zendTileWitness} from "./lib/candidate-zend-tile-field.mjs";

const [checkout,archiveDir,output,...rest]=process.argv.slice(2);
assert.ok(checkout&&archiveDir&&output&&!rest.length,"Usage: node scripts/replay-candidate-zend-tile-field.mjs FROZEN_CHECKOUT ZIP_DIRECTORY OUTPUT");
const evidence=name=>readFile(new URL("../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url));
const vb=await evidence("zend-callback-reinstall"),pb=await evidence("zend-callback-fin"),v=JSON.parse(vb),p=JSON.parse(pb);
assert.equal(sha256(vb),"c222611bdbae6c0a8840b7d140b9e181415bc435894f0498e793ad3abce73f21");
assert.equal(sha256(pb),v.receipts.fin);
const inputs=await zendCallbackInputs(resolve(checkout),"fin"),w=zendTileWitness(p,v);
const open=(id,bytes,digest,inspect)=>withBoundedCandidateArchive({id,size_in_bytes: bytes,digest},join(archiveDir,id+".zip"),128,inspect);
for(const route of directFinRoutes)
{
	const a=p.hosted.uploads[route];
	await open(a.id,a.bytes,a.digest,async root=>{
		for(const pass of ["first","second"])
		{
			const t=p.routes[route].trials[pass],b=await readFile(join(root,pass,"model.json")),m=JSON.parse(b);
			assert.equal(sha256(b),t.release.model);assert.equal(hashBindingIr(m.bindingIr),t.release.binding);
			inputs.checkModel(m,route);assert.deepEqual(checkZendTileFieldModel(m),w.contract);
			assert.equal(sha256(await readFile(join(root,pass,"package-set-receipt.json"))),t.release.receipt);
			for(const row of t.clients["php-wasm"].rows)
			{
				const raw=await readFile(join(root,pass,"records",row.id+".json"));assert.equal(sha256(raw),row.record);
				const e=JSON.parse(raw).phpWasm;checkZendCallbackRun("fin",row.id,e);
				assert.deepEqual([e.component.modelSha256,e.component.bindingIrSha256],[t.release.model,t.release.binding]);
				if(row.id==="boundary")checkZendTileExecutions(e.executions.map(x=>({at: [x.realm,x.arrangement,x.loading,x.mode].join("/"),observation: x.observation})));
			}
		}
	});
}
await open(v.artifact,v.bytes,v.digest,async root=>{
	assert.deepEqual(await readFile(join(root,"fin.json")),pb);
	for(const {route,pass} of w.builds)for(const row of p.routes[route].trials[pass].clients["php-wasm"].rows)
	{
		const file=["fin",route,pass,row.id].join("-")+".json";
		const b=await readFile(join(root,file));assert.equal(checkFreshCallbackRecord(b,p,"fin",route,pass,row,inputs),file);
	}
});
await writeFile(output,canonicalJson(w),{flag: "wx"});console.log("Verified both Tile.digit field routes across four builds and all twelve PHP-Wasm host configurations.");
